"""Server-only card capabilities. Raw tokens are never persisted."""
import hashlib
from fastapi import Header
from sqlalchemy import select
from app.db import Card, MessageRow, now
from app.errors import AppError


def card_header(x_card_token: str | None = Header(default=None)) -> str:
    if not x_card_token or len(x_card_token) > 200:
        raise AppError('CARD_INVALID', 'This voice-card link is not valid.', 401)
    return x_card_token


def valid_card(db, token: str | None, *, lock=False):
    if not token or len(token) > 200:
        raise AppError('CARD_INVALID', 'This voice-card link is not valid.', 401)
    digest = hashlib.sha256(token.encode()).hexdigest()
    query = select(Card).where(Card.token_hash == digest)
    card = db.scalar(query)
    if not card:
        raise AppError('CARD_INVALID', 'This voice-card link is not valid.', 401)
    if lock:
        db.scalar(select(MessageRow).where(MessageRow.id == card.message_id).with_for_update())
        card = db.scalar(query.with_for_update().execution_options(populate_existing=True))
    if card.revoked_at:
        raise AppError('CARD_REVOKED', 'This voice-card link is no longer available.', 410)
    if card.expires_at <= now():
        raise AppError('CARD_EXPIRED', 'This voice-card link has expired.', 410)
    # Lock the parent before a reply is accepted, serializing with edit/deletion.
    query = select(MessageRow).where(MessageRow.id == card.message_id)
    message = db.scalar(query.with_for_update() if lock else query)
    if not message or message.review_state != 'ready' or message.revision != card.message_revision or message.payload.get('approved_revision') != message.revision:
        raise AppError('CARD_REVOKED', 'This voice-card link is no longer available.', 410)
    return card, message
