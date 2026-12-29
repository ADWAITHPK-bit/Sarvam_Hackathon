"""Private cards, linked replies, Family Thread and lifecycle endpoints."""
import hashlib
import os
import secrets
import tempfile
import uuid
from datetime import timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, Header, Request
from fastapi.responses import Response
from pydantic import ValidationError
from sqlalchemy import delete, select, update

from app import storage
from app.audio import AudioError, MAX_BYTES, normalize, probe
from app.capabilities import card_header, valid_card
from app.dates import validate_recording
from app.db import Asset, Card, DateRow, Family, JobRow, MessageRow, Replay, Topic, now
from app.errors import AppError
from app.languages import reply_languages
from app.main import authenticated, db_session, enqueue, owned, replay, require_idle, require_revision, save_replay
from app.schemas import CardCreateInput, CardInput, CardTextReply, EmptyInput, FamilyInput, ReplyMetadata, TopicEdit, TopicState

router = APIRouter()


@router.put('/api/family/{family_id}')
def update_family(family_id: uuid.UUID, body: FamilyInput, owner=Depends(authenticated), db=Depends(db_session)):
    from app.main import serialize_family
    row = owned(db, Family, family_id, owner, lock=True)
    for key, value in body.model_dump().items():
        setattr(row, key, value)
    db.commit()
    return serialize_family(row)


@router.get('/api/messages/{message_id}/cards')
def list_cards(message_id: uuid.UUID, owner=Depends(authenticated), db=Depends(db_session)):
    owned(db, MessageRow, message_id, owner)
    rows = db.scalars(select(Card).where(Card.message_id == message_id, Card.owner_id == owner).order_by(Card.created_at.desc())).all()
    return {'items': [{'id': str(c.id), 'expires_at': c.expires_at.isoformat(), 'revoked_at': c.revoked_at.isoformat() if c.revoked_at else None} for c in rows], 'next_cursor': None}


@router.post('/api/messages/{message_id}/cards', status_code=201)
def create_card(message_id: uuid.UUID, body: CardCreateInput, owner=Depends(authenticated), db=Depends(db_session), idempotency_key: str | None = Header(default=None)):
    message = owned(db, MessageRow, message_id, owner, lock=True)
    require_revision(message, body.revision)
    simple = message.payload.get('kind') in ['text', 'photo']
    if message.payload.get('direction') != 'outbound' or message.review_state != 'ready' or message.payload.get('approved_revision') != message.revision or (not simple and not message.payload.get('translated_asset_id')):
        raise AppError('REVIEW_REQUIRED', 'Approve the current message and create its audio before sharing.', 409)
    route = f'/api/messages/{message_id}/cards'
    previous, pending = replay(db, owner, route, idempotency_key, body.model_dump())
    # The replay record deliberately contains no raw token or share URL.
    if previous:
        old = db.get(Card, uuid.UUID(previous['card_id']))
        if old:
            old.revoked_at = now()
    token = secrets.token_urlsafe(32)
    card = Card(owner_id=owner, message_id=message.id, message_revision=message.revision, sender_name=body.sender_name,
                token_hash=hashlib.sha256(token.encode()).hexdigest(), expires_at=now() + timedelta(days=7))
    db.add(card); db.flush()
    metadata = {'card_id': str(card.id)}
    if previous:
        row = db.get(Replay, (owner, route, uuid.UUID(idempotency_key)))
        row.response = metadata
    else:
        save_replay(db, owner, route, pending, metadata)
    db.commit()
    origin = os.environ.get('FRONTEND_ORIGIN', 'http://127.0.0.1:3000').rstrip('/')
    return {'id': str(card.id), 'message_id': str(message.id), 'expires_at': card.expires_at.isoformat(), 'share_url': f'{origin}/card#{token}'}


@router.delete('/api/cards/{card_id}', status_code=204)
def revoke_card(card_id: uuid.UUID, owner=Depends(authenticated), db=Depends(db_session)):
    row = owned(db, Card, card_id, owner, lock=True)
    row.revoked_at = row.revoked_at or now(); db.commit()
    return Response(status_code=204)


@router.get('/api/card')
def read_card(x_card_token: str = Depends(card_header), db=Depends(db_session)):
    card, message = valid_card(db, x_card_token)
    if message.payload.get('kind') in ['text', 'photo']:
        return {'card_id': str(card.id), 'message_id': str(message.id), 'sender_name': card.sender_name,
                'language': message.payload['target_language'], 'kind': message.payload['kind'],
                'text': message.payload.get('text', ''), 'original_asset_id': message.payload.get('original_asset_id'),
                'is_seed': message.payload.get('is_seed', False)}
    return {'card_id': str(card.id), 'message_id': str(message.id), 'sender_name': card.sender_name, 'language': message.payload['target_language'],
            'original_asset_id': message.payload['original_asset_id'], 'translated_asset_id': message.payload['translated_asset_id'],
            'translated_text': message.payload['target_text'], 'expires_at': card.expires_at.isoformat(), 'is_seed': message.payload.get('is_seed', False)}


@router.post('/api/card/text-replies', status_code=201)
def text_reply(body: CardTextReply, x_card_token: str = Depends(card_header),
               idempotency_key: str | None = Header(default=None), db=Depends(db_session)):
    card, parent = valid_card(db, x_card_token, lock=True)
    previous, pending = replay(db, card.id, '/api/card/text-replies', idempotency_key, body.model_dump())
    if previous:
        return previous
    stamp = now().isoformat()
    row = MessageRow(owner_id=parent.owner_id, family_member_id=parent.family_member_id,
        reply_to_card_id=card.id, reply_to_message_id=parent.id, review_state='ready',
        payload={'kind': 'text', 'direction': 'inbound', 'text': body.text, 'recorded_at': stamp,
                 'received_at': stamp, 'is_seed': parent.payload.get('is_seed', False),
                 'original_asset_id': None, 'translated_asset_id': None})
    db.add(row); db.flush()
    result = {'id': str(row.id)}
    save_replay(db, card.id, '/api/card/text-replies', pending, result)
    db.commit()
    return result


@router.post('/api/card/replies', status_code=202)
async def submit_reply(request: Request, x_card_token: str = Depends(card_header), idempotency_key: str | None = Header(default=None), db=Depends(db_session)):
    card, parent = valid_card(db, x_card_token, lock=True)
    form = await request.form(max_files=1, max_fields=1, max_part_size=MAX_BYTES)
    if set(form.keys()) != {'audio', 'metadata'} or not hasattr(form.get('audio'), 'read'):
        raise AppError('VALIDATION_ERROR', 'Provide a recording and its metadata.', 422)
    try:
        body = ReplyMetadata.model_validate_json(form.get('metadata'))
    except (ValidationError, TypeError):
        raise AppError('VALIDATION_ERROR', 'Check the consent and recording details.', 422) from None
    validate_recording(body.recorded_at, body.recording_timezone)
    audio = form['audio']; data = await audio.read(MAX_BYTES + 1); await audio.close()
    if not data or len(data) > MAX_BYTES:
        raise AppError('UPLOAD_TOO_LARGE', 'Record at most 30 seconds (10 MiB).', 413)
    payload = {**body.model_dump(mode='json'), 'audio_digest': hashlib.sha256(data).hexdigest()}
    previous, pending = replay(db, card.id, '/api/card/replies', idempotency_key, payload)
    if previous:
        return previous
    with tempfile.TemporaryDirectory() as temp:
        source = Path(temp) / 'reply'; source.write_bytes(data)
        try:
            normalize(source, Path(temp) / 'validated.wav'); info = probe(source, require_duration=False)
        except AudioError as error:
            raise AppError(error.code, 'Use a supported recording of at most 30 seconds.', 413 if error.code == 'AUDIO_TOO_LONG' else 415) from None
    mime = 'audio/webm' if 'webm' in info['format'] else 'audio/mp4' if 'mp4' in info['format'] else 'audio/ogg'
    message_id, asset_id = uuid.uuid4(), uuid.uuid4()
    path = storage.upload(parent.owner_id, message_id, asset_id, data, mime)
    reply = MessageRow(id=message_id, owner_id=parent.owner_id, family_member_id=parent.family_member_id,
        reply_to_card_id=card.id, reply_to_message_id=parent.id, payload={
            'direction': 'inbound', 'reply_to_card_id': str(card.id), 'reply_to_message_id': str(parent.id),
            'recorded_at': body.recorded_at.isoformat(), 'recording_timezone': body.recording_timezone,
            'received_at': now().isoformat(), **reply_languages(parent.payload),
            'original_asset_id': str(asset_id), 'translated_asset_id': None, 'transcript': None, 'target_text': None,
            'back_translation': None, 'is_seed': parent.payload.get('is_seed', False), 'consent_at': now().isoformat(), 'consent_version': 1, 'audit': []})
    try:
        db.add(reply); db.flush()
        db.add(Asset(id=asset_id, owner_id=reply.owner_id, message_id=reply.id, path=path, content_type=mime))
        result = {**enqueue(db, reply, 'inbound_reply', payload={'card_id': str(card.id)}), 'reply_to_card_id': str(card.id), 'reply_to_message_id': str(parent.id)}
        save_replay(db, card.id, '/api/card/replies', pending, result); db.commit()
    except Exception:
        db.rollback(); storage.remove([path]); raise
    return result


def topic_document(db, row):
    source = db.get(MessageRow, row.source_message_id)
    if not source or source.review_state == 'deleting' or source.revision != row.source_revision:
        raise AppError('NOT_FOUND', 'This topic’s source has changed.', 404)
    from app.grounding import whitespace
    if whitespace(row.payload['source_quote']) not in whitespace(source.payload.get('transcript') or ''):
        raise AppError('NOT_FOUND', 'This topic’s source has changed.', 404)
    date = db.get(DateRow, row.date_expression_id) if row.date_expression_id else None
    return {**row.payload, 'id': str(row.id), 'family_member_id': str(row.family_member_id), 'source_message_id': str(source.id),
            'source_language': source.payload['source_language'],
            'source_revision': row.source_revision, 'revision': row.revision, 'status': row.status,
            'date_expression_id': str(date.id) if date else None, 'resolved_date': date.payload.get('resolved_date') if date else None,
            'date_status': date.payload['status'] if date else 'undated', 'recorded_at': source.payload['recorded_at'],
            'original_asset_id': source.payload['original_asset_id']}


@router.get('/api/family/{family_id}/topics')
def topics(family_id: uuid.UUID, status: str = 'all', owner=Depends(authenticated), db=Depends(db_session)):
    owned(db, Family, family_id, owner)
    if status not in ['all', 'open', 'closed']:
        raise AppError('VALIDATION_ERROR', 'Choose open, closed or all topics.', 422)
    query = select(Topic).where(Topic.family_member_id == family_id, Topic.owner_id == owner).order_by(Topic.created_at.desc(), Topic.id.desc())
    if status != 'all':
        query = query.where(Topic.status == status)
    result = []
    for row in db.scalars(query.limit(100)):
        try:
            result.append(topic_document(db, row))
        except AppError:
            continue
    return {'items': result, 'next_cursor': None}


@router.patch('/api/topics/{topic_id}')
def edit_topic(topic_id: uuid.UUID, body: TopicEdit, owner=Depends(authenticated), db=Depends(db_session)):
    row = owned(db, Topic, topic_id, owner, lock=True); require_revision(row, body.revision)
    topic_document(db, row)
    row.payload = {**row.payload, **body.model_dump(exclude_none=True, exclude={'revision'})}; row.revision += 1
    db.commit(); return topic_document(db, row)


@router.post('/api/topics/{topic_id}/close')
def close_topic(topic_id: uuid.UUID, body: TopicState, owner=Depends(authenticated), db=Depends(db_session), idempotency_key: str | None = Header(default=None)):
    row = owned(db, Topic, topic_id, owner, lock=True); topic_document(db, row)
    route = f'/api/topics/{topic_id}/close'
    previous, pending = replay(db, owner, route, idempotency_key, body.model_dump())
    if previous:
        return previous
    require_revision(row, body.revision)
    if row.status != 'closed' or row.payload.get('close_reason') != body.reason:
        row.status = 'closed'; row.revision += 1
        row.payload = {**row.payload, 'close_reason': body.reason, 'closed_at': now().isoformat()}
    result = topic_document(db, row); save_replay(db, owner, route, pending, result)
    db.commit(); return result


@router.post('/api/topics/{topic_id}/reopen')
def reopen_topic(topic_id: uuid.UUID, body: CardInput, owner=Depends(authenticated), db=Depends(db_session), idempotency_key: str | None = Header(default=None)):
    row = owned(db, Topic, topic_id, owner, lock=True); topic_document(db, row)
    route = f'/api/topics/{topic_id}/reopen'
    previous, pending = replay(db, owner, route, idempotency_key, body.model_dump())
    if previous:
        return previous
    require_revision(row, body.revision)
    if row.status != 'open':
        row.status = 'open'; row.revision += 1; row.payload = {**row.payload, 'close_reason': None, 'closed_at': None}
    result = topic_document(db, row); save_replay(db, owner, route, pending, result)
    db.commit(); return result


def descendants(db, message_id):
    identifiers = {message_id}
    while True:
        children = set(db.scalars(select(MessageRow.id).where(MessageRow.reply_to_message_id.in_(identifiers))))
        if children <= identifiers:
            return identifiers
        identifiers |= children


@router.get('/api/family/{family_id}/deletions')
def deletion_jobs(family_id: uuid.UUID, owner=Depends(authenticated), db=Depends(db_session)):
    owned(db, Family, family_id, owner)
    rows = db.scalars(select(JobRow).where(JobRow.owner_id == owner, JobRow.kind == 'delete_message',
        JobRow.payload['family_member_id'].astext == str(family_id)).order_by(JobRow.created_at.desc()).limit(20))
    return {'items': [{'id': str(row.id), 'message_id': str(row.message_id) if row.message_id else None,
        'kind': row.kind, 'state': row.state, 'stage': row.stage, 'attempt': row.attempt, 'error': row.error} for row in rows]}


@router.delete('/api/messages/{message_id}', status_code=202)
def delete_message(message_id: uuid.UUID, owner=Depends(authenticated), db=Depends(db_session), idempotency_key: str | None = Header(default=None)):
    route = f'/api/messages/{message_id}/delete'
    previous, pending = replay(db, owner, route, idempotency_key, {})
    if previous:
        return previous
    message = owned(db, MessageRow, message_id, owner, lock=True, allow_deleting=True)
    ids = descendants(db, message.id)
    active = db.scalar(select(JobRow).where(JobRow.message_id == message.id, JobRow.kind == 'delete_message', JobRow.state.in_(['queued', 'running'])))
    if active:
        result = {'job_id': str(active.id), 'state': active.state}
    else:
        db.execute(update(MessageRow).where(MessageRow.id.in_(ids)).values(review_state='deleting'))
        db.execute(update(Card).where(Card.message_id.in_(ids)).values(revoked_at=now()))
        db.execute(update(JobRow).where(JobRow.message_id.in_(ids), JobRow.state.in_(['queued', 'running'])).values(state='failed', error=AppError('INVALID_STATE', 'Message deletion requested.', 409).envelope()['error']))
        result = enqueue(db, message, 'delete_message', payload={'deleted_message_id': str(message.id), 'family_member_id': str(message.family_member_id)})
    save_replay(db, owner, route, pending, result); db.commit()
    return result
