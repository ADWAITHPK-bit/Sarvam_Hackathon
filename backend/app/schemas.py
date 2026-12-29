from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator
from app.languages import Language


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class EmptyInput(StrictModel):
    pass


class ChatInput(StrictModel):
    family_member_id: UUID
    text: str = Field(default="", max_length=2000)


class CardTextReply(StrictModel):
    text: str = Field(min_length=1, max_length=2000)


class FamilyInput(StrictModel):
    name: str = Field(min_length=1, max_length=80)
    relationship: str = Field(min_length=1, max_length=40)
    native_language: Language = "hi-IN"
    form_of_address: str = Field(min_length=1, max_length=80)
    phone_number: str | None = Field(default=None, max_length=30)


class UploadMetadata(StrictModel):
    family_member_id: UUID
    source_language: Language | Literal['auto'] = "auto"
    recorded_at: datetime
    recording_timezone: str = Field(max_length=80)
    consent: Literal[True]


class EditInput(StrictModel):
    revision: int = Field(ge=1)
    transcript: str | None = Field(default=None, min_length=1, max_length=1000)
    target_text: str | None = Field(default=None, min_length=1, max_length=1000)
    recorded_at: datetime | None = None
    recording_timezone: str | None = Field(default=None, max_length=80)

    @model_validator(mode="after")
    def single_edit(self):
        alternatives = [self.transcript is not None, self.target_text is not None,
                        self.recorded_at is not None and self.recording_timezone is not None]
        if sum(alternatives) != 1 or (self.recorded_at is None) != (self.recording_timezone is None):
            raise ValueError("Edit exactly one text field or both recording metadata fields.")
        return self


class DateInput(StrictModel):
    revision: int = Field(ge=1)
    status: Literal["confirmed", "unresolved"]
    resolved_date: date | None

    @model_validator(mode="after")
    def valid_decision(self):
        if (self.status == "confirmed") != (self.resolved_date is not None):
            raise ValueError("A confirmed date requires a date; unresolved must be null.")
        return self


class ApprovalInput(StrictModel):
    revision: int = Field(ge=1)
    back_translation_reviewed: Literal[True]


class CardInput(StrictModel):
    revision: int = Field(ge=1)


class CardCreateInput(CardInput):
    sender_name: str = Field(default='आपका परिवार', min_length=1, max_length=80)


class ReplyMetadata(StrictModel):
    recorded_at: datetime
    recording_timezone: str = Field(max_length=80)
    consent: Literal[True]


class TopicEdit(StrictModel):
    revision: int = Field(ge=1)
    title: str | None = Field(default=None, min_length=1, max_length=120)
    question: str | None = Field(default=None, min_length=1, max_length=300)

    @model_validator(mode="after")
    def nonempty(self):
        if self.title is None and self.question is None:
            raise ValueError('Provide a title or question.')
        return self


class TopicState(StrictModel):
    revision: int = Field(ge=1)
    reason: Literal['followed_up', 'dismissed'] = 'followed_up'
