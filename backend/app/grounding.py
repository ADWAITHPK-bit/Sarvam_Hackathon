from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, field_validator


class TopicCandidate(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    source_quote: str = Field(min_length=1, max_length=1000)
    title: str = Field(min_length=1, max_length=120)
    question: str = Field(min_length=1, max_length=300)
    date_expressions: list[str] = Field(max_length=3)

    @field_validator("source_quote", "title", "question")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Blank topic field")
        return value


class ExtractedTopics(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    topics: list[TopicCandidate] = Field(max_length=2)


def whitespace(value: str) -> str:
    return " ".join(value.split())


def verified_candidates(transcript: str, candidates: ExtractedTopics) -> tuple[list[dict], int]:
    verified, rejected = [], 0
    for item in candidates.topics:
        quote = whitespace(item.source_quote)
        if quote not in whitespace(transcript) or any(
            not whitespace(expression) or whitespace(expression) not in quote
            for expression in item.date_expressions
        ):
            rejected += 1
            continue
        verified.append({
            "source_quote": item.source_quote,
            "title": item.title,
            "question": item.question,
            "status": "open",
            "dates": [
                {"source_quote": expression, "resolved_date": None, "status": "pending"}
                for expression in item.date_expressions
            ],
        })
    return verified, rejected
