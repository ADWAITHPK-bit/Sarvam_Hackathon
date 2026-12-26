"""Explicit real Supabase/Sarvam sender acceptance checks; no mocks or silent skips."""
import os
import time
import uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from supabase import create_client

from app.audio import binary, run_audio
from app.config import ROOT, load_settings
from app.db import Asset, Card, DateRow, Family, JobRow, MessageRow, Replay, session
from app.main import app
from app.worker import claim, process


@pytest.fixture(scope="module")
def services():
    load_settings()
    required = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "DATABASE_URL", "SARVAM_API_KEY"]
    missing = [key for key in required if not os.environ.get(key)]
    if missing:
        pytest.fail("Real sender gate blocked: configure " + ", ".join(missing) + ". No mock fallback was used.")
    if os.environ.get("BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS") != "1":
        pytest.fail("Use an isolated Supabase test project and set BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS=1.")
    return create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])


@pytest.fixture(scope="module")
def actors(services):
    actors = []
    created_owners = []
    try:
        for _ in range(2):
            email = f"baatcheet-sample-{uuid.uuid4()}@example.invalid"
            response = services.auth.admin.generate_link({"type": "magiclink", "email": email})
            created_owners.append(uuid.UUID(response.user.id))
            public = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_PUBLISHABLE_KEY"])
            result = public.auth.verify_otp({"token_hash": response.properties.hashed_token, "type": "email"})
            actors.append((uuid.UUID(result.user.id), {"Authorization": f"Bearer {result.session.access_token}"}))
        yield actors
    finally:
        # Also clean up if verification fails before the fixture reaches yield.
        for owner in created_owners:
            with session() as db:
                paths = [a.path for a in db.scalars(select(Asset).where(Asset.owner_id == owner))]
                if paths:
                    services.storage.from_("family-audio").remove(paths)
                message_ids = list(db.scalars(select(MessageRow.id).where(MessageRow.owner_id == owner)))
                card_ids = list(db.scalars(select(Card.id).where(Card.owner_id == owner)))
                db.execute(delete(Replay).where(Replay.owner_id.in_(card_ids)))
                db.execute(delete(DateRow).where(DateRow.message_id.in_(message_ids)))
                for model in [JobRow, Asset, MessageRow, Family, Replay]:
                    db.execute(delete(model).where(model.owner_id == owner))
                db.commit()
            services.auth.admin.delete_user(str(owner))


def headers(actor):
    return {**actor[1], "Idempotency-Key": str(uuid.uuid4())}


def run_queued(job_id):
    claimed = claim()
    assert claimed and str(claimed[0]) == job_id, "Use an isolated empty test queue."
    process(*claimed)


def test_real_sender_upload_review_dates_edit_and_approval(actors, tmp_path):
    with TestClient(app) as client:
        owner, stranger = actors
        body = {"name": "Sample grandmother", "relationship": "grandmother", "native_language": "hi-IN", "form_of_address": "Dadi", "phone_number": None}
        family_headers = headers(owner)
        first = client.post("/api/family", json=body, headers=family_headers)
        assert first.status_code == 201
        family_id = first.json()["id"]
        assert client.post("/api/family", json=body, headers=family_headers).json()["id"] == family_id
        assert client.post("/api/family", json={**body, "name": "Changed"}, headers=family_headers).status_code == 409
        source = ROOT / ".local/phase1/english.wav"
        assert source.is_file(), "Generate labelled phase-one synthetic audio first."
        browser_audio = tmp_path / "sample.webm"
        run_audio([binary("ffmpeg"), "-nostdin", "-v", "error", "-i", str(source), "-c:a", "libopus", str(browser_audio)])
        import json
        metadata = {"family_member_id": family_id, "source_language": "auto", "recorded_at": datetime.now(timezone.utc).isoformat(), "recording_timezone": "Asia/Kolkata", "consent": True}
        upload_headers = headers(owner)
        def send():
            return client.post("/api/messages", headers=upload_headers, data={"metadata": json.dumps(metadata)}, files={"audio": ("sample.webm", browser_audio.read_bytes(), "audio/webm")})
        response = send(); assert response.status_code == 202
        assert send().json()["message_id"] == response.json()["message_id"]
        message_id = response.json()["message_id"]
        run_queued(response.json()["job_id"])
        document = client.get(f"/api/messages/{message_id}", headers=owner[1]).json()
        assert document["review_state"] == "needs_review"
        assert document["target_text"] and document["back_translation"]
        assert client.get(f"/api/messages/{message_id}", headers=stranger[1]).status_code == 404
        assert client.get(f"/api/media/{document['original_asset_id']}", headers=stranger[1]).status_code == 404
        if document["dates"]:
            result = client.post(f"/api/messages/{message_id}/approve", headers=headers(owner), json={"revision": 1, "back_translation_reviewed": True})
            assert result.status_code == 409 and result.json()["error"]["code"] == "DATE_CONFIRMATION_REQUIRED"
        for date in document["dates"]:
            assert client.put(f"/api/messages/{message_id}/dates/{date['id']}", headers=owner[1], json={"revision": 1, "status": "unresolved", "resolved_date": None}).status_code == 200
        result = client.patch(f"/api/messages/{message_id}", headers=owner[1], json={"revision": 1, "transcript": "Dadi, Ravi is not going tomorrow."})
        assert result.status_code == 202
        assert client.post(f"/api/messages/{message_id}/approve", headers=headers(owner), json={"revision": 1, "back_translation_reviewed": True}).status_code == 409
        run_queued(result.json()["job_id"])
        document = client.get(f"/api/messages/{message_id}", headers=owner[1]).json()
        assert document["revision"] == 2 and document["translated_asset_id"] is None
        for date in document["dates"]:
            assert client.put(f"/api/messages/{message_id}/dates/{date['id']}", headers=owner[1], json={"revision": 2, "status": "unresolved", "resolved_date": None}).status_code == 200
        result = client.post(f"/api/messages/{message_id}/approve", headers=headers(owner), json={"revision": 2, "back_translation_reviewed": True})
        assert result.status_code == 202
        run_queued(result.json()["job_id"])
        document = client.get(f"/api/messages/{message_id}", headers=owner[1]).json()
        assert document["review_state"] == "ready" and document["translated_asset_id"]
        assert client.get(f"/api/media/{document['translated_asset_id']}", headers={**owner[1], "Range": "bytes=0-43"}).status_code == 206
