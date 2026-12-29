from __future__ import annotations

import hashlib
import json
import os
import tempfile
import uuid
from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path

from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import ValidationError
from sqlalchemy import delete, func, select, text, update
from starlette.exceptions import HTTPException as StarletteHTTPException
from supabase import ClientOptions, create_client

from app import storage
from app.audio import AudioError, MAX_BYTES, probe
from app.chat import MAX_PHOTO_BYTES, photo_type
from app.config import load_settings
from app.dates import validate_recording
from app.db import Asset, Card, DateRow, Family, JobRow, MessageRow, Replay, Topic, now, session
from app.errors import AppError
from app.languages import outbound_languages
from app.schemas import ApprovalInput, ChatInput, DateInput, EditInput, EmptyInput, FamilyInput, UploadMetadata


@asynccontextmanager
async def lifespan(app):
    load_settings()
    yield


app = FastAPI(title="BaatCheet sender API", version="0.2.0", lifespan=lifespan)
load_settings()
origins = os.environ.get("CORS_ORIGINS", "http://127.0.0.1:3000,http://localhost:3000").split(",")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
                   allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "Range", "X-Card-Token"],
                   expose_headers=["Content-Range", "Accept-Ranges"])


@app.exception_handler(AppError)
async def app_error(request, error):
    headers = {"Cache-Control": "no-store"}
    if error.status == 429:
        headers["Retry-After"] = "60"
    return JSONResponse(error.envelope(), status_code=error.status, headers=headers)


@app.exception_handler(RequestValidationError)
async def validation_error(request, error):
    # FastAPI errors contain raw input, so return field locations only.
    problem = AppError("VALIDATION_ERROR", "Check the request fields and try again.", 422,
                       details={"fields": [".".join(str(p) for p in item["loc"]) for item in error.errors()]})
    return JSONResponse(problem.envelope(), status_code=422)


@app.exception_handler(StarletteHTTPException)
async def http_error(request, error):
    code = "NOT_FOUND" if error.status_code == 404 else "INVALID_REQUEST"
    return JSONResponse(AppError(code, "Check the request and try again.", error.status_code).envelope(), status_code=error.status_code)


@app.exception_handler(Exception)
async def internal_error(request, error):
    return JSONResponse(AppError("SERVICE_UNAVAILABLE", "The service is unavailable. Try again shortly.", 503, True).envelope(), status_code=503)


@app.middleware("http")
async def cache_and_size(request: Request, call_next):
    length = request.headers.get("content-length")
    if length and (not length.isdecimal() or int(length) > MAX_BYTES + 65536):
        return JSONResponse(AppError("UPLOAD_TOO_LARGE", "Record a shorter message (maximum 10 MiB).", 413).envelope(), status_code=413)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


def authenticated(authorization: str | None = Header(default=None)) -> uuid.UUID:
    if not authorization or not authorization.startswith("Bearer "):
        raise AppError("AUTH_REQUIRED", "Sign in to continue.", 401)
    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_PUBLISHABLE_KEY")
    if not url or not key:
        raise AppError("SERVICE_NOT_CONFIGURED", "Supabase sign-in is not configured yet.", 503)
    try:
        client = create_client(url, key, options=ClientOptions(persist_session=False, auto_refresh_token=False))
        user = client.auth.get_user(authorization[7:]).user
        return uuid.UUID(user.id)
    except Exception:
        raise AppError("AUTH_INVALID", "Your session expired. Please sign in again.", 401) from None


def db_session():
    try:
        with session() as db:
            yield db
    except AppError:
        raise


def require_access_headers(authorization: str | None = Header(default=None), x_card_token: str | None = Header(default=None)):
    # Reject anonymous calls before constructing a database session. This also
    # preserves the auth boundary in fresh installs and credential-free CI.
    if not authorization and not x_card_token:
        raise AppError('AUTH_REQUIRED', 'Sign in to continue.', 401)
    if authorization and not authorization.startswith('Bearer '):
        raise AppError('AUTH_REQUIRED', 'Sign in to continue.', 401)
    if x_card_token and len(x_card_token) > 200:
        raise AppError('CARD_INVALID', 'This voice-card link is not valid.', 401)


def owned(db, model, identifier, owner, *, lock=False, allow_deleting=False):
    query = select(model).where(model.id == identifier, model.owner_id == owner)
    row = db.scalar(query.with_for_update() if lock else query)
    if row is None or (model is MessageRow and row.review_state == 'deleting' and not allow_deleting):
        raise AppError("NOT_FOUND", "That item could not be found.", 404)
    return row


def require_revision(message, revision):
    if message.revision != revision:
        raise AppError("REVISION_CONFLICT", "This message changed. Refresh before editing.", 409,
                       details={"current_revision": message.revision})


def require_idle(db, message):
    if db.scalar(select(JobRow.id).where(JobRow.message_id == message.id, JobRow.state.in_(["queued", "running"]))):
        raise AppError("INVALID_STATE", "Wait for the current processing step to finish.", 409)


def replay(db, owner, route, key, payload):
    if key is None:
        raise AppError("INVALID_REQUEST", "An Idempotency-Key is required.")
    try:
        identifier = uuid.UUID(key)
    except ValueError:
        raise AppError("INVALID_REQUEST", "Idempotency-Key must be a UUID.") from None
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:value, 0))"),
               {"value": f"{owner}:{route}:{identifier}"})
    fingerprint = hashlib.sha256(json.dumps(payload, sort_keys=True, default=str).encode()).hexdigest()
    row = db.get(Replay, (owner, route, identifier))
    if row and row.expires_at < now():
        db.delete(row); db.flush(); row = None
    if row:
        if row.fingerprint != fingerprint:
            raise AppError("IDEMPOTENCY_CONFLICT", "This retry key was already used for a different request.", 409)
        if row.response.get('deleted'):
            raise AppError('NOT_FOUND', 'That item was deleted. Start a new message instead of retrying it.', 404)
        return row.response, None
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:value, 0))"),
               {"value": f"sender-rate:{owner}"})
    recent = db.scalar(select(func.count()).select_from(Replay).where(
        Replay.owner_id == owner, Replay.expires_at > now() + timedelta(hours=24, minutes=-1)))
    if recent >= 10:
        raise AppError("RATE_LIMITED", "Please wait a minute before starting another request.", 429, True)
    return None, (identifier, fingerprint)


def save_replay(db, owner, route, pending, response):
    identifier, fingerprint = pending
    db.add(Replay(owner_id=owner, route=route, key=identifier, fingerprint=fingerprint,
                  response=response, expires_at=now() + timedelta(hours=24)))


def enqueue(db, message, kind, *, payload=None, attempt=1):
    job = JobRow(owner_id=message.owner_id, message_id=message.id, revision=message.revision,
                 kind=kind, payload=payload or {}, attempt=attempt)
    db.add(job); db.flush()
    return {"message_id": str(message.id), "job_id": str(job.id), "state": "queued", "revision": message.revision}


def serialize_family(row, db=None):
    count = db.scalar(select(func.count()).select_from(Topic).join(MessageRow, Topic.source_message_id == MessageRow.id).where(
        Topic.family_member_id == row.id, Topic.owner_id == row.owner_id, Topic.status == 'open',
        Topic.source_revision == MessageRow.revision, MessageRow.review_state != 'deleting')) if db else 0
    latest = db.scalar(select(MessageRow).where(MessageRow.family_member_id == row.id,
        MessageRow.owner_id == row.owner_id, MessageRow.review_state != 'deleting',
        func.coalesce(MessageRow.payload['kind'].astext, 'voice') == 'voice').order_by(MessageRow.created_at.desc()).limit(1)) if db else None
    return {"id": str(row.id), 'open_topic_count': count,
            'last_voice_note': {'transcript': latest.payload.get('transcript'), 'recorded_at': latest.payload['recorded_at'], 'is_seed': latest.payload.get('is_seed',False)} if latest else None,
            **{key: getattr(row, key) for key in
            ["name", "relationship", "native_language", "form_of_address", "phone_number"]}}


def serialize_message(db, row):
    dates = db.scalars(select(DateRow).where(DateRow.message_id == row.id, DateRow.revision == row.revision).order_by(DateRow.id)).all()
    payload = {key: value for key, value in row.payload.items() if key not in ["audit", "extracted_topics", "dates_revision", "topics_revision"]}
    current_job = db.scalar(select(JobRow).where(JobRow.message_id == row.id, JobRow.revision == row.revision)
                            .order_by(JobRow.created_at.desc()).limit(1))
    return {**payload, "id": str(row.id), "family_member_id": str(row.family_member_id),
            "reply_to_card_id": str(row.reply_to_card_id) if row.reply_to_card_id else None,
            "reply_to_message_id": str(row.reply_to_message_id) if row.reply_to_message_id else None,
            "revision": row.revision, "review_state": row.review_state,
            "current_job_id": str(current_job.id) if current_job else None,
            "dates": [{"id": str(d.id), **d.payload} for d in dates]}


@app.get("/api/health")
def health():
    names = ["SARVAM_API_KEY", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "DATABASE_URL"]
    return {"status": "ok", "configured": all(os.environ.get(k) for k in names)}


@app.get("/api/family")
def families(owner=Depends(authenticated), db=Depends(db_session)):
    rows = db.scalars(select(Family).where(Family.owner_id == owner).order_by(Family.created_at)).all()
    return {"items": [serialize_family(row, db) for row in rows], "next_cursor": None}


@app.post("/api/family", status_code=201)
def add_family(body: FamilyInput, owner=Depends(authenticated), db=Depends(db_session),
               idempotency_key: str | None = Header(default=None)):
    previous, pending = replay(db, owner, "/api/family", idempotency_key, body.model_dump())
    if previous:
        return previous
    row = Family(owner_id=owner, **body.model_dump()); db.add(row); db.flush()
    response = serialize_family(row)
    save_replay(db, owner, "/api/family", pending, response); db.commit()
    return response


@app.post("/api/messages", status_code=202)
async def upload_message(request: Request, owner=Depends(authenticated), db=Depends(db_session),
                         idempotency_key: str | None = Header(default=None)):
    form = await request.form(max_files=1, max_fields=1, max_part_size=MAX_BYTES)
    if set(form.keys()) != {"audio", "metadata"}:
        raise AppError("VALIDATION_ERROR", "Provide an audio file and recording metadata.", 422)
    audio, metadata = form.get("audio"), form.get("metadata")
    if not hasattr(audio, "read") or not isinstance(metadata, str):
        raise AppError("INVALID_REQUEST", "Provide a recording and its metadata.")
    try:
        body = UploadMetadata.model_validate_json(metadata)
    except ValidationError:
        raise AppError("VALIDATION_ERROR", "Check the family, consent and recording details.", 422) from None
    validate_recording(body.recorded_at, body.recording_timezone)
    family = owned(db, Family, body.family_member_id, owner)
    data = await audio.read(MAX_BYTES + 1)
    await audio.close()
    if not data or len(data) > MAX_BYTES:
        raise AppError("UPLOAD_TOO_LARGE", "Record a shorter message (maximum 10 MiB).", 413)
    payload = {**body.model_dump(mode="json"), "audio_digest": hashlib.sha256(data).hexdigest()}
    previous, pending = replay(db, owner, "/api/messages", idempotency_key, payload)
    if previous:
        return previous
    # Validate container and duration before storing or starting a billable AI job.
    from app.audio import normalize
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp) / "upload"
        path.write_bytes(data)
        try:
            normalize(path, Path(temp) / "validated.wav")
            info = probe(path, require_duration=False)
        except AudioError as error:
            raise AppError(error.code, "Use a supported recording of at most 30 seconds.",
                           413 if error.code in ["AUDIO_TOO_LONG", "UPLOAD_TOO_LARGE"] else 415) from None
    mime = "audio/webm" if "webm" in info["format"] else "audio/mp4" if "mp4" in info["format"] else "audio/ogg"
    message_id, asset_id = uuid.uuid4(), uuid.uuid4()
    object_path = storage.upload(owner, message_id, asset_id, data, mime)
    message = MessageRow(id=message_id, owner_id=owner, family_member_id=body.family_member_id,
        payload={"direction": "outbound", "reply_to_card_id": None, "reply_to_message_id": None,
                 **outbound_languages(body.source_language, family.native_language),
                 "recorded_at": body.recorded_at.isoformat(), "recording_timezone": body.recording_timezone,
                 "received_at": now().isoformat(), "original_asset_id": str(asset_id), "translated_asset_id": None,
                 "transcript": None, "target_text": None, "back_translation": None, "is_seed": False,
                 "consent_at": now().isoformat(), "consent_version": 1, "audit": []})
    db.add(message); db.flush()
    db.add(Asset(id=asset_id, owner_id=owner, message_id=message_id, path=object_path, content_type=mime))
    response = enqueue(db, message, "outbound_review")
    save_replay(db, owner, "/api/messages", pending, response); db.commit()
    return response


@app.get("/api/messages/{message_id}")
def get_message(message_id: uuid.UUID, owner=Depends(authenticated), db=Depends(db_session)):
    return serialize_message(db, owned(db, MessageRow, message_id, owner))


@app.get("/api/family/{family_id}/messages")
def get_messages(family_id: uuid.UUID, owner=Depends(authenticated), db=Depends(db_session)):
    owned(db, Family, family_id, owner)
    rows = db.scalars(select(MessageRow).where(MessageRow.family_member_id == family_id, MessageRow.owner_id == owner, MessageRow.review_state != 'deleting',
                      func.coalesce(MessageRow.payload['kind'].astext, 'voice') == 'voice')
                      .order_by(MessageRow.created_at.desc()).limit(20)).all()
    return {"items": [serialize_message(db, row) for row in rows], "next_cursor": None}


@app.get('/api/family/{family_id}/chat-items')
def chat_items(family_id: uuid.UUID, owner=Depends(authenticated), db=Depends(db_session)):
    owned(db, Family, family_id, owner)
    rows = db.scalars(select(MessageRow).where(MessageRow.family_member_id == family_id,
        MessageRow.owner_id == owner, MessageRow.review_state != 'deleting',
        MessageRow.payload['kind'].astext.in_(['text', 'photo']))
        .order_by(MessageRow.created_at.desc()).limit(50)).all()
    return {'items': [serialize_message(db, row) for row in rows]}


@app.post('/api/chat-items', status_code=201)
async def send_chat_item(request: Request, owner=Depends(authenticated), db=Depends(db_session),
                         idempotency_key: str | None = Header(default=None)):
    form = await request.form(max_files=1, max_fields=1, max_part_size=MAX_PHOTO_BYTES)
    if set(form.keys()) - {'metadata', 'photo'} or 'metadata' not in form:
        raise AppError('VALIDATION_ERROR', 'Provide a message and optional photo.', 422)
    try:
        body = ChatInput.model_validate_json(form['metadata'])
    except (ValidationError, TypeError):
        raise AppError('VALIDATION_ERROR', 'Check the message details.', 422) from None
    family = owned(db, Family, body.family_member_id, owner)
    photo = form.get('photo')
    data, mime = b'', None
    if photo is not None:
        if not hasattr(photo, 'read'):
            raise AppError('VALIDATION_ERROR', 'Choose a photo file.', 422)
        data = await photo.read(MAX_PHOTO_BYTES + 1)
        await photo.close()
        mime = photo_type(data)
    if not body.text and not data:
        raise AppError('VALIDATION_ERROR', 'Type a message or attach a photo.', 422)
    previous, pending = replay(db, owner, '/api/chat-items', idempotency_key,
        {**body.model_dump(mode='json'), 'photo_digest': hashlib.sha256(data).hexdigest()})
    if previous:
        return previous
    message_id, asset_id = uuid.uuid4(), uuid.uuid4()
    stamp = now().isoformat()
    path = storage.upload(owner, message_id, asset_id, data, mime) if data else None
    try:
        row = MessageRow(id=message_id, owner_id=owner, family_member_id=body.family_member_id,
            review_state='ready', payload={'kind': 'photo' if data else 'text', 'direction': 'outbound',
            'text': body.text, 'recorded_at': stamp, 'received_at': stamp, 'is_seed': False,
            'target_language': family.native_language,
            'original_asset_id': str(asset_id) if data else None, 'translated_asset_id': None,
            'approved_revision': 1, 'audit': []})
        db.add(row); db.flush()
        if data:
            db.add(Asset(id=asset_id, owner_id=owner, message_id=message_id, path=path, content_type=mime))
        result = serialize_message(db, row)
        save_replay(db, owner, '/api/chat-items', pending, result)
        db.commit()
        return result
    except Exception:
        db.rollback()
        if path:
            storage.remove([path])
        raise


@app.patch("/api/messages/{message_id}", status_code=202)
def edit_message(message_id: uuid.UUID, body: EditInput, owner=Depends(authenticated), db=Depends(db_session)):
    message = owned(db, MessageRow, message_id, owner, lock=True)
    require_revision(message, body.revision); require_idle(db, message)
    data = dict(message.payload)
    audit = list(data.get("audit", [])); audit.append({"revision": message.revision, "at": now().isoformat(),
        "transcript": data["transcript"], "target_text": data["target_text"], "recorded_at": data["recorded_at"], "recording_timezone": data["recording_timezone"]})
    data["audit"] = audit
    if body.transcript is not None:
        data.update(transcript=body.transcript, target_text=None, back_translation=None)
    elif body.target_text is not None:
        data.update(target_text=body.target_text, back_translation=None)
    else:
        validate_recording(body.recorded_at, body.recording_timezone)
        data.update(recorded_at=body.recorded_at.isoformat(), recording_timezone=body.recording_timezone)
    data["translated_asset_id"] = None
    data.pop('extracted_topics', None)
    data.pop("approved_revision", None)
    message.payload = data; message.revision += 1; message.review_state = "processing"
    db.execute(update(Card).where(Card.message_id == message.id).values(revoked_at=now()))
    db.execute(delete(Topic).where(Topic.source_message_id == message.id))
    db.execute(delete(DateRow).where(DateRow.message_id == message.id))
    response = enqueue(db, message, "inbound_reply" if data.get('direction') == 'inbound' else "outbound_review",
                       payload={'card_id': str(message.reply_to_card_id)} if message.reply_to_card_id else {}); db.commit()
    return response


@app.put("/api/messages/{message_id}/dates/{date_id}")
def decide_date(message_id: uuid.UUID, date_id: uuid.UUID, body: DateInput, owner=Depends(authenticated), db=Depends(db_session)):
    message = owned(db, MessageRow, message_id, owner, lock=True)
    require_revision(message, body.revision); require_idle(db, message)
    row = db.scalar(select(DateRow).where(DateRow.id == date_id, DateRow.message_id == message.id, DateRow.revision == message.revision))
    if not row:
        raise AppError("NOT_FOUND", "That date expression could not be found.", 404)
    if message.review_state != "needs_review":
        raise AppError("INVALID_STATE", "Dates can be changed while reviewing the current message.", 409)
    row.payload = {**row.payload, "status": body.status, "resolved_date": body.resolved_date.isoformat() if body.resolved_date else None,
                   "confirmed_by": str(owner), "confirmed_at": now().isoformat()}
    db.commit()
    return {"id": str(row.id), "message_id": str(message.id), "revision": message.revision, **row.payload}


@app.post("/api/messages/{message_id}/approve", status_code=202)
def approve_message(message_id: uuid.UUID, body: ApprovalInput, owner=Depends(authenticated), db=Depends(db_session),
                    idempotency_key: str | None = Header(default=None)):
    message = owned(db, MessageRow, message_id, owner, lock=True)
    if message.payload.get('direction') == 'inbound':
        raise AppError('INVALID_STATE', 'Replies are labelled AI translations; only outbound messages need sharing approval.', 409)
    require_revision(message, body.revision)
    route = f"/api/messages/{message_id}/approve"
    previous, pending = replay(db, owner, route, idempotency_key, body.model_dump())
    if previous:
        return previous
    require_revision(message, body.revision); require_idle(db, message)
    if message.review_state != "needs_review" or not message.payload.get("back_translation"):
        raise AppError("REVIEW_REQUIRED", "Review the current translation before approving.", 409)
    dates = db.scalars(select(DateRow).where(DateRow.message_id == message.id, DateRow.revision == message.revision)).all()
    if any(date.payload["status"] == "pending" for date in dates):
        raise AppError("DATE_CONFIRMATION_REQUIRED", "Confirm each date or leave it explicitly unresolved.", 409)
    message.payload = {**message.payload, "approved_revision": message.revision, "approved_at": now().isoformat()}
    message.review_state = "generating_audio"
    response = enqueue(db, message, "outbound_audio")
    save_replay(db, owner, route, pending, response); db.commit()
    return response


@app.get("/api/jobs/{job_id}")
def get_job(job_id: uuid.UUID, authorization: str | None = Header(default=None), x_card_token: str | None = Header(default=None), _access=Depends(require_access_headers), db=Depends(db_session)):
    if authorization:
        row = owned(db, JobRow, job_id, authenticated(authorization))
    elif x_card_token:
        from app.capabilities import valid_card
        card, _ = valid_card(db, x_card_token)
        row = db.get(JobRow, job_id)
        if not row or row.kind != 'inbound_reply' or row.payload.get('card_id') != str(card.id):
            raise AppError('NOT_FOUND', 'That job could not be found.', 404)
    else:
        authenticated(None)
    return {"id": str(row.id), "message_id": str(row.message_id) if row.message_id else None, "kind": row.kind, "state": row.state,
            "stage": row.stage, "attempt": row.attempt, "error": row.error}


@app.post("/api/jobs/{job_id}/retry", status_code=202)
def retry_job(job_id: uuid.UUID, body: EmptyInput, authorization: str | None = Header(default=None), x_card_token: str | None = Header(default=None), _access=Depends(require_access_headers), db=Depends(db_session),
                    idempotency_key: str | None = Header(default=None)):
    if authorization:
        owner = authenticated(authorization); actor = owner
        failed = owned(db, JobRow, job_id, owner)
    elif x_card_token:
        from app.capabilities import valid_card
        card, _ = valid_card(db, x_card_token)
        failed = db.get(JobRow, job_id)
        if not failed or failed.kind != 'inbound_reply' or failed.payload.get('card_id') != str(card.id):
            raise AppError('NOT_FOUND', 'That job could not be found.', 404)
        owner, actor = card.owner_id, card.id
    else:
        authenticated(None)
    route = f"/api/jobs/{job_id}/retry"
    previous, pending = replay(db, actor, route, idempotency_key, {})
    if previous:
        return previous
    message = owned(db, MessageRow, failed.message_id, owner, lock=True, allow_deleting=failed.kind == 'delete_message')
    require_idle(db, message)
    if failed.state != "failed" or message.revision != failed.revision:
        raise AppError("INVALID_STATE", "Only a failed job for the current revision can be retried.", 409)
    message.review_state = 'deleting' if failed.kind == 'delete_message' else "generating_audio" if failed.kind == "outbound_audio" else "processing"
    response = enqueue(db, message, failed.kind, payload=failed.payload, attempt=failed.attempt + 1)
    response["retry_of"] = str(failed.id)
    save_replay(db, actor, route, pending, response); db.commit()
    return response


@app.get("/api/media/{asset_id}")
def media(asset_id: uuid.UUID, authorization: str | None = Header(default=None), x_card_token: str | None = Header(default=None), _access=Depends(require_access_headers), db=Depends(db_session), range: str | None = Header(default=None)):
    if authorization:
        owner = authenticated(authorization)
        row = owned(db, Asset, asset_id, owner); owned(db, MessageRow, row.message_id, owner)
    elif x_card_token:
        from app.capabilities import valid_card
        _, message = valid_card(db, x_card_token)
        if str(asset_id) not in [message.payload['original_asset_id'], message.payload.get('translated_asset_id')]:
            raise AppError('NOT_FOUND', 'That recording could not be found.', 404)
        row = db.get(Asset, asset_id)
        if not row or row.message_id != message.id:
            raise AppError('NOT_FOUND', 'That recording could not be found.', 404)
    else:
        authenticated(None)
    data = storage.download(row.path)
    headers = {"Accept-Ranges": "bytes"}
    if range:
        import re
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", range)
        if not match or (not match[1] and not match[2]):
            return Response(status_code=416, headers={"Content-Range": f"bytes */{len(data)}"})
        start = int(match[1]) if match[1] else max(0, len(data) - int(match[2]))
        end = min(len(data) - 1, int(match[2])) if match[1] and match[2] else len(data) - 1
        if start > end or start >= len(data):
            return Response(status_code=416, headers={"Content-Range": f"bytes */{len(data)}"})
        headers["Content-Range"] = f"bytes {start}-{end}/{len(data)}"
        return Response(data[start:end + 1], status_code=206, headers=headers, media_type=row.content_type)
    return Response(data, headers=headers, media_type=row.content_type)


from app.family_routes import router as family_router
app.include_router(family_router)
