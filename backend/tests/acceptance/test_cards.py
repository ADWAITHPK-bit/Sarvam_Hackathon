"""Real hosted card/reply/thread gate using labelled synthetic recordings.

No provider or database mocks. A specifically named storage-failure injection
checks cleanup recovery before retrying against actual private storage.
"""
import json
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from test_sender import actors, services, headers, run_queued
from app import storage
from app.audio import binary, run_audio
from app.config import ROOT
from app.db import Asset, Card, MessageRow, Replay, Topic, now, session
from app.errors import AppError
from app.grounding import whitespace
from app.main import app


@pytest.fixture(scope='module')
def flow(actors, tmp_path_factory):
    owner, stranger = actors
    folder = tmp_path_factory.mktemp('cards-real-audio')
    english, hindi = folder / 'english.webm', folder / 'hindi.webm'
    for source, target in [('english', english), ('hindi', hindi)]:
        run_audio([binary('ffmpeg'), '-nostdin', '-v', 'error', '-i', str(ROOT / f'.local/phase1/{source}.wav'), '-c:a', 'libopus', str(target)])
    with TestClient(app) as client:
        family = client.post('/api/family', headers=headers(owner), json={'name': 'Sample grandmother', 'relationship': 'grandmother', 'form_of_address': 'Dadi', 'phone_number': '+919999999999'}).json()
        metadata = {'family_member_id': family['id'], 'source_language': 'en-IN', 'recorded_at': now().isoformat(), 'recording_timezone': 'Asia/Kolkata', 'consent': True}
        upload = client.post('/api/messages', headers=headers(owner), data={'metadata': json.dumps(metadata)}, files={'audio': ('english.webm', english.read_bytes(), 'audio/webm')})
        assert upload.status_code == 202
        message_id = upload.json()['message_id']
        assert client.post(f'/api/messages/{message_id}/cards', headers=headers(owner), json={'revision': 1}).status_code == 409
        run_queued(upload.json()['job_id'])
        message = client.get(f'/api/messages/{message_id}', headers=owner[1]).json()
        for date in message['dates']:
            assert client.put(f"/api/messages/{message_id}/dates/{date['id']}", headers=owner[1], json={'revision': 1, 'status': 'unresolved', 'resolved_date': None}).status_code == 200
        approved = client.post(f'/api/messages/{message_id}/approve', headers=headers(owner), json={'revision': 1, 'back_translation_reviewed': True})
        assert approved.status_code == 202
        run_queued(approved.json()['job_id'])
        with session() as db, db.begin():
            row = db.get(MessageRow, uuid.UUID(message_id)); row.payload = {**row.payload, 'is_seed': True}
        yield client, owner, stranger, family, message_id, hindi


def issue(client, owner, message_id, key=None):
    request_headers = {**owner[1], 'Idempotency-Key': key or str(uuid.uuid4())}
    result = client.post(f'/api/messages/{message_id}/cards', headers=request_headers, json={'revision': 1, 'sender_name': 'Sample grandchild'})
    assert result.status_code == 201
    card = result.json()
    return card, {'X-Card-Token': card['share_url'].split('#', 1)[1]}


def test_rotation_expiry_revocation_and_media_boundaries(flow):
    client, owner, stranger, family, mid, _ = flow
    key = str(uuid.uuid4())
    first, old = issue(client, owner, mid, key)
    card, access = issue(client, owner, mid, key)
    assert first['id'] != card['id']
    assert client.get('/api/card', headers=old).status_code == 410
    doc = client.get('/api/card', headers=access).json()
    assert doc['sender_name'] == 'Sample grandchild' and doc['is_seed'] is True
    assert client.get(f"/api/media/{doc['original_asset_id']}", headers={**access, 'Range': 'bytes=0-31'}).status_code == 206
    assert client.get(f"/api/media/{uuid.uuid4()}", headers=access).status_code == 404
    assert client.get('/api/family', headers=access).status_code == 401
    assert client.delete(f"/api/cards/{card['id']}", headers=stranger[1]).status_code == 404
    with session() as db, db.begin():
        replay = db.get(Replay, (owner[0], f'/api/messages/{mid}/cards', uuid.UUID(key)))
        assert set(replay.response) == {'card_id'}
        assert access['X-Card-Token'] not in json.dumps(replay.response)
        db.get(Card, uuid.UUID(card['id'])).expires_at = now() - timedelta(seconds=1)
    assert client.get('/api/card', headers=access).status_code == 410
    assert client.get(f"/api/media/{doc['original_asset_id']}", headers=access).status_code == 410
    card, access = issue(client, owner, mid)
    assert client.delete(f"/api/cards/{card['id']}", headers=owner[1]).status_code == 204
    assert client.delete(f"/api/cards/{card['id']}", headers=owner[1]).status_code == 204
    assert client.get('/api/card', headers=access).status_code == 410


def test_linked_reply_grounded_topics_and_durable_deletion(flow, monkeypatch):
    client, owner, stranger, family, mid, hindi = flow
    card, access = issue(client, owner, mid)
    metadata = {'recorded_at': now().isoformat(), 'recording_timezone': 'Asia/Kolkata', 'consent': True}
    reply_headers = {**access, 'Idempotency-Key': str(uuid.uuid4())}
    def send(meta=metadata, audio=None):
        return client.post('/api/card/replies', headers=reply_headers, data={'metadata': json.dumps(meta)}, files={'audio': ('hindi.webm', hindi.read_bytes() if audio is None else audio, 'audio/webm')})
    assert send({**metadata, 'reply_to_message_id': mid}).status_code == 422
    assert send(audio=b'not audio').status_code == 415
    reply = send(); assert reply.status_code == 202
    result = reply.json(); assert send().json() == result
    assert result['reply_to_card_id'] == card['id'] and result['reply_to_message_id'] == mid
    assert client.get(f"/api/jobs/{result['job_id']}", headers=access).status_code == 200
    assert client.get(f"/api/messages/{result['message_id']}", headers=access).status_code == 401
    run_queued(result['job_id'])
    _, other_access = issue(client, owner, mid)
    assert client.get(f"/api/jobs/{result['job_id']}", headers=other_access).status_code == 404
    assert client.post(f"/api/jobs/{result['job_id']}/retry", headers={**other_access, 'Idempotency-Key': str(uuid.uuid4())}, json={}).status_code == 404
    reply_doc = client.get(f"/api/messages/{result['message_id']}", headers=owner[1]).json()
    assert reply_doc['direction'] == 'inbound' and reply_doc['target_language'] == 'en-IN'
    assert reply_doc['target_text'] and reply_doc['back_translation']
    assert client.get(f"/api/media/{reply_doc['original_asset_id']}", headers=access).status_code == 404
    topic_list = client.get(f"/api/family/{family['id']}/topics", headers=owner[1]).json()['items']
    assert topic_list, 'This real scan/exam sample should produce at least one grounded follow-up topic.'
    topic = topic_list[0]
    assert whitespace(topic['source_quote']) in whitespace(reply_doc['transcript'])
    assert topic['quote_translation'] and topic['resolved_date'] is None
    assert client.get(f"/api/family/{family['id']}/topics", headers=stranger[1]).status_code == 404
    assert client.patch(f"/api/topics/{topic['id']}", headers=owner[1], json={'revision': 1, 'source_quote': 'invented'}).status_code == 422
    edited = client.patch(f"/api/topics/{topic['id']}", headers=owner[1], json={'revision': 1, 'question': 'How did the appointment go?'}).json()
    assert edited['revision'] == 2
    assert client.post(f"/api/topics/{topic['id']}/close", headers=headers(owner), json={'revision': 1}).status_code == 409
    close_headers = headers(owner)
    closed = client.post(f"/api/topics/{topic['id']}/close", headers=close_headers, json={'revision': 2, 'reason': 'followed_up'}).json()
    assert client.post(f"/api/topics/{topic['id']}/close", headers=close_headers, json={'revision': 2, 'reason': 'followed_up'}).json() == closed
    assert closed['status'] == 'closed'
    reopened = client.post(f"/api/topics/{topic['id']}/reopen", headers=headers(owner), json={'revision': closed['revision']}).json()
    assert reopened['status'] == 'open'
    dismissed = client.post(f"/api/topics/{topic['id']}/close", headers=headers(owner), json={'revision': reopened['revision'], 'reason': 'dismissed'}).json()
    assert dismissed['close_reason'] == 'dismissed'
    assert client.post(f"/api/topics/{topic['id']}/reopen", headers=headers(owner), json={'revision': dismissed['revision']}).status_code == 200
    # Delete just one pending reply while its parent card stays valid. A retry
    # of the removed reply must not return a nonexistent job or recreate audio.
    second_headers = {**access, 'Idempotency-Key': str(uuid.uuid4())}
    second_meta = {**metadata, 'recorded_at': now().isoformat()}
    def send_second():
        return client.post('/api/card/replies', headers=second_headers, data={'metadata': json.dumps(second_meta)}, files={'audio': ('hindi.webm', hindi.read_bytes(), 'audio/webm')})
    second = send_second(); assert second.status_code == 202
    removed_reply = client.delete(f"/api/messages/{second.json()['message_id']}", headers=headers(owner))
    assert removed_reply.status_code == 202
    run_queued(removed_reply.json()['job_id'])
    assert client.get('/api/card', headers=access).status_code == 200
    assert send_second().status_code == 404
    if topic['date_expression_id']:
        confirmed = client.put(f"/api/messages/{result['message_id']}/dates/{topic['date_expression_id']}", headers=owner[1], json={'revision': 1, 'status': 'confirmed', 'resolved_date': '2027-01-01'})
        assert confirmed.status_code == 200
        assert any(t['resolved_date'] == '2027-01-01' for t in client.get(f"/api/family/{family['id']}/topics", headers=owner[1]).json()['items'])
    changed = client.patch(f"/api/messages/{result['message_id']}", headers=owner[1], json={'revision': 1, 'transcript': 'मेरा स्कैन शुक्रवार को है।'})
    assert changed.status_code == 202
    assert client.get(f"/api/family/{family['id']}/topics", headers=owner[1]).json()['items'] == []
    with session() as db:
        paths = [a.path for a in db.scalars(select(Asset).where(Asset.owner_id == owner[0]))]
    delete_headers = headers(owner)
    deletion = client.delete(f'/api/messages/{mid}', headers=delete_headers)
    assert deletion.status_code == 202
    assert client.get(f'/api/messages/{mid}', headers=owner[1]).status_code == 404
    assert client.get('/api/card', headers=access).status_code == 410
    assert client.get(f"/api/media/{reply_doc['original_asset_id']}", headers=owner[1]).status_code == 404
    # Explicit error injection, then retry using actual storage, not a mocked success.
    real_remove = storage.remove
    def fail_cleanup(paths):
        raise AppError('STORAGE_FAILED', 'Injected cleanup failure for recovery test.', 502, True)
    monkeypatch.setattr(storage, 'remove', fail_cleanup)
    run_queued(deletion.json()['job_id'])
    assert client.get(f"/api/jobs/{deletion.json()['job_id']}", headers=owner[1]).json()['state'] == 'failed'
    monkeypatch.setattr(storage, 'remove', real_remove)
    retry = client.post(f"/api/jobs/{deletion.json()['job_id']}/retry", headers=headers(owner), json={})
    assert retry.status_code == 202
    run_queued(retry.json()['job_id'])
    receipt = client.get(f"/api/jobs/{retry.json()['job_id']}", headers=owner[1]).json()
    assert receipt['state'] == 'succeeded' and receipt['message_id'] is None
    assert client.delete(f'/api/messages/{mid}', headers=delete_headers).json()['job_id'] == deletion.json()['job_id']
    with session() as db:
        assert not db.scalar(select(MessageRow.id).where(MessageRow.owner_id == owner[0]))
        assert not db.scalar(select(Asset.id).where(Asset.owner_id == owner[0]))
        assert not db.scalar(select(Topic.id).where(Topic.owner_id == owner[0]))
    for path in paths:
        with pytest.raises(AppError):
            storage.download(path)
