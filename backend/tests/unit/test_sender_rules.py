from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.dates import candidates, validate_recording
from app.errors import AppError
from app.main import app
from app.schemas import ApprovalInput, DateInput, EditInput, EmptyInput, UploadMetadata


def test_kal_has_two_candidates_and_never_a_resolved_date():
    found = candidates("Ravi कल नहीं जा रहा है।", "2026-12-24T20:00:00+00:00", "Asia/Kolkata")
    assert found[0]["candidate_dates"] == ["2026-12-24", "2026-12-26"]
    assert found[0]["resolved_date"] is None
    assert found[0]["status"] == "pending"


def test_friday_and_month_day_are_not_auto_confirmed():
    found = candidates("Friday, then 15 March", "2026-12-24T10:00:00+00:00", "Asia/Kolkata")
    assert len(found) == 2
    assert found[0]["candidate_dates"] == ["2026-12-18", "2026-12-25"]
    assert found[1]["candidate_dates"] == []
    assert all(item["resolved_date"] is None for item in found)


@pytest.mark.parametrize("zone", ["Mars/Olympus", ""])
def test_invalid_timezone_is_rejected(zone):
    with pytest.raises(AppError):
        validate_recording(datetime.now(timezone.utc), zone)


def test_naive_or_implausible_recording_date_is_rejected():
    for value in [datetime.now(), datetime.now(timezone.utc) + timedelta(days=1)]:
        with pytest.raises(AppError):
            validate_recording(value, "Asia/Kolkata")


@pytest.mark.parametrize("body", [
    {"revision": 1, "transcript": "Hello", "target_text": "Hi"},
    {"revision": 1, "recorded_at": "2026-12-24T10:00:00Z"},
    {"revision": 1, "transcript": " "},
    {"revision": 1, "transcript": "Hello", "approved": True},
])
def test_edit_rejects_ambiguous_or_invalid_changes(body):
    with pytest.raises(ValidationError):
        EditInput.model_validate(body)


def test_date_confirmation_requires_an_actual_date():
    with pytest.raises(ValidationError):
        DateInput(revision=1, status="confirmed", resolved_date=None)
    with pytest.raises(ValidationError):
        DateInput(revision=1, status="unresolved", resolved_date="2026-12-25")
    assert DateInput(revision=1, status="unresolved", resolved_date=None).resolved_date is None


def test_approval_requires_review_acknowledgment():
    with pytest.raises(ValidationError):
        ApprovalInput(revision=1, back_translation_reviewed=False)


def test_retry_rejects_unknown_fields():
    with pytest.raises(ValidationError):
        EmptyInput.model_validate({"override_owner": "not-allowed"})


def test_sender_and_media_endpoints_never_allow_anonymous_access():
    with TestClient(app) as client:
        for path in ["/api/family", "/api/messages/00000000-0000-0000-0000-000000000001",
                     "/api/jobs/00000000-0000-0000-0000-000000000001", "/api/media/00000000-0000-0000-0000-000000000001"]:
            result = client.get(path)
            assert result.status_code == 401
            assert result.json()["error"]["code"] == "AUTH_REQUIRED"


def test_health_does_not_expose_credentials():
    with TestClient(app) as client:
        payload = client.get("/api/health").json()
    assert set(payload) == {"status", "configured"}
