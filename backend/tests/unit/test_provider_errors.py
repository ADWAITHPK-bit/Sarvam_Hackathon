import pytest

from app.sarvam import ProviderError, SarvamPipeline


def test_provider_failure_does_not_expose_response_body_or_credentials():
    # Explicit test double for error redaction, never integration evidence.
    class FakeProviderFailure(Exception):
        body = {"request_id": "synthetic-request", "secret": "must-not-appear"}
        status_code = 403

    pipeline = object.__new__(SarvamPipeline)
    pipeline.events = []

    def explicit_failure_fixture():
        raise FakeProviderFailure("private transcript and must-not-appear")

    with pytest.raises(ProviderError) as caught:
        pipeline.call("translate", "fixture-model", explicit_failure_fixture)
    assert caught.value.status == 403
    assert caught.value.request_id == "synthetic-request"
    assert "must-not-appear" not in str(caught.value)
    assert "private transcript" not in str(caught.value)
    assert pipeline.events == []
