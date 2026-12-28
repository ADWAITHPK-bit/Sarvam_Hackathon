"""Full worker/API round trips in each supported language, real hosted services.

The leased queue supports cooperating test processes and the normal worker.
Synthetic samples are produced by scripts/verify-multilingual.py and are never
real family notes. Each synthetic actor cleans up only its own completed flow.
"""
import json
import time
import uuid

import pytest
from fastapi.testclient import TestClient

from test_sender import actors, services, headers
from app.audio import binary, run_audio
from app.config import ROOT
from app.db import now, session, JobRow
from app.worker import claim, process
from app.languages import LANGUAGES
from app.main import app
from app.grounding import whitespace


def run_queued(job_id):
    """Cooperate with parallel synthetic suites through the real leased queue.

    A process may execute another test actor's job, then wait for its own. Each
    actor cleans up only after its own complete flow has finished. A normal
    worker may cooperate through the same production claim/lease mechanism.
    """
    deadline = time.monotonic() + 420
    while time.monotonic() < deadline:
        with session() as db:
            job = db.get(JobRow, uuid.UUID(job_id))
            assert job is not None, 'The synthetic job disappeared.'
            state = job.state
            if state == 'succeeded':
                return
            if state == 'failed':
                pytest.fail(f"Synthetic processing failed: {(job.error or {}).get('code', 'UNKNOWN')}")
        claimed = claim()
        if claimed:
            process(*claimed)
        else:
            time.sleep(1)
    pytest.fail('Synthetic processing exceeded its verification timeout.')


@pytest.mark.parametrize('item', LANGUAGES, ids=lambda item:item['code'])
def test_real_multilingual_outbound_card_and_reply(actors, tmp_path, item, record_property):
    owner, _ = actors; code=item['code']
    source=ROOT/'.local/multilingual/en-IN.wav'
    native=ROOT/f'.local/multilingual/{code}.wav'
    assert source.is_file() and native.is_file(), 'Generate the explicit synthetic provider matrix first.'
    english,reply=tmp_path/'english.webm',tmp_path/'reply.webm'
    for original,target in [(source,english),(native,reply)]:
        run_audio([binary('ffmpeg'),'-nostdin','-v','error','-i',str(original),'-c:a','libopus',str(target)])
    with TestClient(app) as client:
        family=client.post('/api/family',headers=headers(owner),json={'name':f'Sample {item["name"]} family','relationship':'grandparent','form_of_address':'Family','native_language':code}).json()
        metadata={'family_member_id':family['id'],'source_language':'en-IN','recorded_at':now().isoformat(),'recording_timezone':'Asia/Kolkata','consent':True}
        submitted=client.post('/api/messages',headers=headers(owner),data={'metadata':json.dumps(metadata)},files={'audio':('sample.webm',english.read_bytes(),'audio/webm')})
        assert submitted.status_code==202
        run_queued(submitted.json()['job_id']);mid=submitted.json()['message_id']
        read=lambda:client.get(f'/api/messages/{mid}',headers=owner[1]).json()
        document=read();assert document['review_state']=='needs_review'
        assert document['target_language']==code and document['back_translation_language']=='en-IN'
        assert document['target_text'] and document['back_translation']
        assert document['dates'] and all(d['resolved_date'] is None for d in document['dates'])
        for date in document['dates']:
            assert client.put(f'/api/messages/{mid}/dates/{date["id"]}',headers=owner[1],json={'revision':1,'status':'unresolved','resolved_date':None}).status_code==200
        approved=client.post(f'/api/messages/{mid}/approve',headers=headers(owner),json={'revision':1,'back_translation_reviewed':True})
        assert approved.status_code==202;run_queued(approved.json()['job_id'])
        document=read();assert document['review_state']=='ready'
        audio=client.get(f'/api/media/{document["translated_asset_id"]}',headers=owner[1]);assert audio.status_code==200 and audio.content[:4]==b'RIFF'
        card=client.post(f'/api/messages/{mid}/cards',headers=headers(owner),json={'revision':1,'sender_name':'Sample family'});assert card.status_code==201
        access={'X-Card-Token':card.json()['share_url'].split('#')[1]}
        assert client.get('/api/card',headers=access).json()['language']==code
        # Contact edits cannot silently change a previously approved card/reply pair.
        assert client.put(f'/api/family/{family["id"]}',headers=owner[1],json={'name':family['name'],'relationship':'grandparent','form_of_address':'Family','native_language':'hi-IN' if code!='hi-IN' else 'ta-IN'}).status_code==200
        sent=client.post('/api/card/replies',headers={**access,'Idempotency-Key':str(uuid.uuid4())},data={'metadata':json.dumps({'recorded_at':now().isoformat(),'recording_timezone':'Asia/Kolkata','consent':True})},files={'audio':('reply.webm',reply.read_bytes(),'audio/webm')})
        assert sent.status_code==202;run_queued(sent.json()['job_id'])
        inbound=client.get(f'/api/messages/{sent.json()["message_id"]}',headers=owner[1]).json()
        assert inbound['review_state']=='needs_review'
        assert inbound['source_language']==code and inbound['target_language']=='en-IN' and inbound['back_translation_language']==code
        assert inbound['transcript'] and inbound['target_text'] and inbound['back_translation'] and inbound['translated_asset_id']
        audio=client.get(f'/api/media/{inbound["translated_asset_id"]}',headers=owner[1]);assert audio.status_code==200 and audio.content[:4]==b'RIFF'
        assert inbound['dates'] and all(d['resolved_date'] is None for d in inbound['dates'])
        topics=client.get(f'/api/family/{family["id"]}/topics',headers=owner[1]).json()['items']
        # The extraction contract permits no useful topic. Never require the
        # model to invent one just to populate the thread for a simple update.
        assert isinstance(topics, list)
        record_property('language', code)
        record_property('grounded_topic_count', len(topics))
        assert all(whitespace(t['source_quote']) in whitespace(inbound['transcript']) for t in topics)
        assert all(t['source_language']==code and t['quote_translation'] for t in topics)
        assert client.delete(f'/api/cards/{card.json()["id"]}',headers=owner[1]).status_code==204
        assert client.get('/api/card',headers=access).status_code==410
