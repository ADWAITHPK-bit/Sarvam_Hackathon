import pytest
import json

from app.verify import EVIDENCE, check_review, prepare

pytestmark = pytest.mark.live


@pytest.fixture(scope="module")
def real_hindi_run(request):
    # No fake responses and no skip for missing credentials, tools, assets or reviewers.
    if request.config.getoption("--use-recorded-evidence"):
        print("RECORDED EVIDENCE: checking a previous real run; no new API calls.")
        assert check_review() == [], "Recorded artifacts must have current human approval."
        return json.loads((EVIDENCE / "phase1-report.json").read_text(encoding="utf-8"))
    return prepare()


def test_real_hindi_provider_pipeline(real_hindi_run):
    assert real_hindi_run["technical_status"] == "passed"
    assert len(real_hindi_run["samples"]) == 3
    assert len(real_hindi_run["prompts"]) == 10
    assert real_hindi_run["topics"]["topics"]
    assert all(topic["quote_translation"] for topic in real_hindi_run["topics"]["topics"])


def test_hindi_human_review_is_a_hard_gate(real_hindi_run):
    assert check_review() == [], "Fluent Hindi approval is pending; later build phases are blocked."
