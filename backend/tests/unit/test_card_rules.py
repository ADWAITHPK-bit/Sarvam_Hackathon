from datetime import datetime, timezone
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from app.main import app
from app.schemas import CardCreateInput, ReplyMetadata, TopicEdit


def test_reply_cannot_choose_its_parent_or_owner():
    body = {'recorded_at': datetime.now(timezone.utc), 'recording_timezone': 'Asia/Kolkata', 'consent': True}
    for field in ['family_member_id', 'reply_to_card_id', 'reply_to_message_id', 'owner_id']:
        with pytest.raises(ValidationError):
            ReplyMetadata.model_validate({**body, field: 'untrusted'})


def test_topic_quotes_and_translation_are_read_only():
    for field in ['source_quote', 'source_message_id', 'quote_translation', 'resolved_date', 'status']:
        with pytest.raises(ValidationError):
            TopicEdit.model_validate({'revision': 1, 'title': 'Update', field: 'untrusted'})


def test_card_requires_current_revision_and_a_nonblank_sender():
    for body in [{'revision': 0}, {'revision': 1, 'sender_name': ' '}, {'revision': 1, 'approved': True}]:
        with pytest.raises(ValidationError):
            CardCreateInput.model_validate(body)


def test_missing_or_overlong_card_capability_is_rejected_without_echoing_it():
    with TestClient(app) as client:
        assert client.get('/api/card').status_code == 401
        marker = 'private-token-not-to-be-echoed-' * 9
        response = client.get('/api/card', headers={'X-Card-Token': marker})
        assert response.status_code == 401 and marker not in response.text
        assert client.post('/api/card/replies').status_code == 401


def test_anonymous_guards_do_not_open_the_database(monkeypatch):
    import app.main as main
    def unavailable_database():
        raise AssertionError('Anonymous calls must not open a database session.')
    monkeypatch.setattr(main, 'session', unavailable_database)
    with TestClient(app) as client:
        for path in ['/api/media/00000000-0000-0000-0000-000000000001', '/api/jobs/00000000-0000-0000-0000-000000000001', '/api/card']:
            assert client.get(path).status_code == 401
        assert client.post('/api/card/replies').status_code == 401
