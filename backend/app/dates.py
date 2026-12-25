"""Conservative date candidates; user confirmation is always required."""
from __future__ import annotations

import re
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.errors import AppError

PATTERN = re.compile(
    r"\b(?:today|tomorrow|yesterday|kal|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b"
    r"|(?<!\w)(?:कल|आज|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार|रविवार)(?!\w)"
    r"|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:\s+\d{4})?\b"
    r"|\d{1,2}\s*(?:जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर)(?:\s+\d{4})?"
    r"|\b\d{4}-\d{2}-\d{2}\b", re.IGNORECASE,
)
WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
HINDI_DAYS = ["सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार"]


def validate_recording(recorded_at: datetime, timezone: str):
    if recorded_at.tzinfo is None:
        raise AppError("RECORDING_METADATA_INVALID", "The recording timestamp must include a timezone.")
    try:
        ZoneInfo(timezone)
    except (ZoneInfoNotFoundError, ValueError):
        raise AppError("RECORDING_METADATA_INVALID", "Choose a valid recording timezone.") from None
    from datetime import timezone as utc
    now = datetime.now(utc.utc)
    if recorded_at > now + timedelta(minutes=5) or recorded_at < now - timedelta(days=30):
        raise AppError("RECORDING_METADATA_INVALID", "Check the recording date and timezone, then try again.")


def candidates(text: str, recorded_at: str, timezone: str) -> list[dict]:
    reference = datetime.fromisoformat(recorded_at).astimezone(ZoneInfo(timezone)).date()
    expressions = []
    for match in PATTERN.finditer(text):
        quote = match.group()
        value = quote.lower()
        possibilities = []
        if value in ["kal", "कल"]:
            possibilities = [(reference + timedelta(days=n)).isoformat() for n in [-1, 1]]
        elif value in ["today", "आज", "tomorrow", "yesterday"]:
            offset = {"today": 0, "आज": 0, "tomorrow": 1, "yesterday": -1}[value]
            possibilities = [(reference + timedelta(days=offset)).isoformat()]
        elif value in WEEKDAYS + HINDI_DAYS:
            day = WEEKDAYS.index(value) if value in WEEKDAYS else HINDI_DAYS.index(value)
            ahead = (day - reference.weekday()) % 7
            possibilities = sorted({(reference + timedelta(days=ahead)).isoformat(),
                                    (reference + timedelta(days=ahead - 7)).isoformat()})
        # Never choose a year or date implicitly for month/day or unknown expressions.
        expressions.append({"source_quote": quote, "candidate_dates": possibilities,
                            "resolved_date": None, "status": "pending"})
    return expressions
