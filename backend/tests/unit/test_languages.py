import json
import uuid
from datetime import datetime, timezone
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.languages import LANGUAGES, outbound_languages, reply_languages
from app.schemas import FamilyInput, UploadMetadata
from app.sarvam import SarvamPipeline, ProviderError


@pytest.mark.parametrize('item', LANGUAGES, ids=lambda item: item['code'])
def test_language_is_supported_through_family_upload_and_frozen_reply(item):
    code = item['code']
    family = FamilyInput(name='Sample', relationship='grandparent', native_language=code, form_of_address='Family')
    upload = UploadMetadata(family_member_id=uuid.uuid4(), source_language=code,
        recorded_at=datetime.now(timezone.utc), recording_timezone='Asia/Kolkata', consent=True)
    assert upload.source_language == family.native_language == code
    outbound = outbound_languages('en-IN', code)
    assert reply_languages(outbound) == {'source_language':code, 'target_language':'en-IN', 'back_translation_language':code}
    # A sender can speak any supported language, not only English.
    assert reply_languages(outbound_languages(code, 'hi-IN'))['target_language'] == code


def test_auto_detect_uses_english_for_sender_review_and_unsupported_languages_are_rejected():
    assert outbound_languages('auto','ta-IN')['back_translation_language'] == 'en-IN'
    with pytest.raises(ValidationError):
        FamilyInput(name='Sample', relationship='family', native_language='fr-FR', form_of_address='Family')


@pytest.mark.parametrize('item', LANGUAGES, ids=lambda item: item['code'])
def test_each_locale_has_all_controls_and_real_spoken_assets(item):
    root = Path(__file__).resolve().parents[3]
    source=json.loads((root/'config/recipient-en.json').read_text(encoding='utf-8'))
    localized=json.loads((root/f'frontend/src/lib/locales/{item["code"]}.json').read_text(encoding='utf-8'))
    assert set(localized['text']) == set(source['text'])
    assert '{name}' in localized['text']['message']
    folder=root/'frontend/public/prompts'/item['code'].split('-')[0]
    for key in source['prompts']:
        audio=(folder/f'{key}.wav').read_bytes()
        assert audio[:4] == b'RIFF' and audio[8:12] == b'WAVE'


def test_native_dates_reject_invented_quotes_and_remain_unresolved(monkeypatch):
    # Explicit isolated provider response tests, not live model-quality evidence.
    from types import SimpleNamespace as NS
    provider=object.__new__(SarvamPipeline); provider.config={'chat':'test'}
    def response(values): return NS(choices=[NS(message=NS(content=json.dumps({'expressions':values})))])
    monkeypatch.setattr(provider, 'call', lambda *args: response(['நாளை']))
    assert provider.date_expressions('நாளை வருகிறேன்') == ['நாளை']
    monkeypatch.setattr(provider, 'call', lambda *args: response(['invented quote']))
    with pytest.raises(ProviderError): provider.date_expressions('நாளை வருகிறேன்')


@pytest.mark.parametrize('code,transcript,phrase', [
    ('en-IN', 'I will visit next week.', 'next week'),
    ('hi-IN', 'मैं अगले हफ़्ते आऊँगा।', 'अगले हफ़्ते'),
])
def test_worker_checks_additional_english_and_hindi_dates(monkeypatch, code, transcript, phrase):
    """Isolated worker regression: explicit in-memory DB/provider doubles only.

    The phrases deliberately fall outside the conservative regex. This proves
    English/Hindi are not skipped by the multilingual extraction stage, without
    claiming live model evidence or touching the acceptance suite's queue.
    """
    from types import SimpleNamespace as NS
    from app import worker

    message = NS(id=uuid.uuid4(), revision=1, review_state='processing', payload={
        'source_language': code, 'target_language': 'ta-IN',
        'back_translation_language': code, 'transcript': transcript,
        'target_text': 'Explicit test fixture translation',
        'back_translation': 'Explicit test fixture back-translation',
        'recorded_at': '2026-12-24T10:00:00+00:00',
        'recording_timezone': 'Asia/Kolkata',
    })
    job = NS(state='running', stage='queued')
    rows, checked = [], []

    class Database:
        def __enter__(self): return self
        def __exit__(self, *_): return False
        def begin(self): return self
        def execute(self, _): pass
        def add(self, row): rows.append(row)
        def flush(self): pass
        def get(self, *_): return job

    class Provider:
        def date_expressions(self, value):
            checked.append(value)
            return [phrase]

    def checkpoint(_job_id, _lease, stage, fields=None):
        job.stage = stage
        if fields: message.payload.update(fields)
        return dict(message.payload), uuid.uuid4(), message.id, 'outbound_review'

    monkeypatch.setattr(worker, 'session', Database)
    monkeypatch.setattr(worker, 'owned_job', lambda *_: (job, message))
    monkeypatch.setattr(worker, 'checkpoint', checkpoint)
    monkeypatch.setattr(worker, 'heartbeat', lambda *_: None)
    monkeypatch.setattr(worker, 'SarvamPipeline', Provider)

    worker.process(uuid.uuid4(), uuid.uuid4())
    assert checked == [transcript]
    assert job.state == 'succeeded' and message.review_state == 'needs_review'
    assert [row.payload for row in rows] == [{
        'source_quote': phrase, 'candidate_dates': [],
        'resolved_date': None, 'status': 'pending',
    }]
