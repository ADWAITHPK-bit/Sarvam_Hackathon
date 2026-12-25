import pytest
from pydantic import ValidationError

from app.grounding import ExtractedTopics, verified_candidates


def candidate(quote="मेरा स्कैन शुक्रवार को है।", dates=None):
    return {"source_quote": quote, "title": "Scan", "question": "How did your scan go?",
            "date_expressions": ["शुक्रवार"] if dates is None else dates}


def test_exact_quote_and_ambiguous_date_remain_pending():
    source = "मेरा स्कैन शुक्रवार को है।"
    accepted, rejected = verified_candidates(source, ExtractedTopics(topics=[candidate()]))
    assert rejected == 0
    assert accepted[0]["dates"] == [{"source_quote": "शुक्रवार", "resolved_date": None, "status": "pending"}]


def test_invented_health_detail_is_rejected():
    accepted, rejected = verified_candidates("I am fine.", ExtractedTopics(topics=[candidate()]))
    assert accepted == [] and rejected == 1


def test_only_whitespace_is_normalized():
    accepted, _ = verified_candidates("मेरा  स्कैन\nशुक्रवार को है।", ExtractedTopics(topics=[candidate()]))
    assert len(accepted) == 1
    accepted, _ = verified_candidates("मेरा स्कैन शुक्रवार को है!", ExtractedTopics(topics=[candidate()]))
    assert accepted == []


def test_invented_date_expression_is_rejected():
    accepted, rejected = verified_candidates("मेरा स्कैन शुक्रवार को है।", ExtractedTopics(topics=[candidate(dates=["Monday"])]))
    assert accepted == [] and rejected == 1


@pytest.mark.parametrize("quote", ["", "   "])
def test_blank_quotes_fail_schema(quote):
    with pytest.raises(ValidationError):
        ExtractedTopics(topics=[candidate(quote, [])])


def test_more_than_two_topics_fails_schema():
    with pytest.raises(ValidationError):
        ExtractedTopics(topics=[candidate()] * 3)


def test_unknown_fields_are_rejected():
    with pytest.raises(ValidationError):
        ExtractedTopics(topics=[{**candidate(), "diagnosis": "invented"}])
