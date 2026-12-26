from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone
from functools import lru_cache

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Text, create_engine, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from app.config import load_settings


def now():
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Family(Base):
    __tablename__ = "family_members"
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID, index=True)
    name: Mapped[str] = mapped_column(String(80))
    relationship: Mapped[str] = mapped_column(String(40))
    native_language: Mapped[str] = mapped_column(String(10), default="hi-IN")
    form_of_address: Mapped[str] = mapped_column(String(80))
    phone_number: Mapped[str | None] = mapped_column(String(30), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class MessageRow(Base):
    __tablename__ = "voice_messages"
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID, index=True)
    family_member_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("family_members.id"))
    reply_to_card_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("voice_cards.id", ondelete="CASCADE", use_alter=True), nullable=True)
    reply_to_message_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("voice_messages.id", ondelete="CASCADE"), nullable=True)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    review_state: Mapped[str] = mapped_column(String(24), default="processing")
    # Versioned text and recording metadata; original source is retained in the audit history.
    payload: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class DateRow(Base):
    __tablename__ = "date_expressions"
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    message_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("voice_messages.id", ondelete="CASCADE"), index=True)
    revision: Mapped[int] = mapped_column(Integer)
    payload: Mapped[dict] = mapped_column(JSONB)


class Asset(Base):
    __tablename__ = "audio_assets"
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID, index=True)
    message_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("voice_messages.id", ondelete="CASCADE"))
    path: Mapped[str] = mapped_column(Text, unique=True)
    content_type: Mapped[str] = mapped_column(String(80))


class JobRow(Base):
    __tablename__ = "processing_jobs"
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID, index=True)
    message_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("voice_messages.id", ondelete="SET NULL"), nullable=True)
    revision: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(32))
    state: Mapped[str] = mapped_column(String(16), default="queued")
    stage: Mapped[str] = mapped_column(String(32), default="queued")
    attempt: Mapped[int] = mapped_column(Integer, default=1)
    payload: Mapped[dict] = mapped_column(JSONB, default=dict)
    error: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    lease_owner: Mapped[uuid.UUID | None] = mapped_column(UUID, nullable=True)
    lease_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    __table_args__ = (Index("one_active_message_job", "message_id", unique=True,
                           postgresql_where=text("state IN ('queued', 'running')")),)


class Replay(Base):
    __tablename__ = "idempotency_records"
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True)
    route: Mapped[str] = mapped_column(String(200), primary_key=True)
    key: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64))
    response: Mapped[dict] = mapped_column(JSONB)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Card(Base):
    __tablename__ = "voice_cards"
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID, index=True)
    message_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("voice_messages.id", ondelete="CASCADE"), index=True)
    message_revision: Mapped[int] = mapped_column(Integer)
    sender_name: Mapped[str] = mapped_column(String(80), default='आपका परिवार')
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Topic(Base):
    __tablename__ = "family_topics"
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID, index=True)
    family_member_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("family_members.id"), index=True)
    source_message_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("voice_messages.id", ondelete="CASCADE"), index=True)
    source_revision: Mapped[int] = mapped_column(Integer)
    date_expression_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("date_expressions.id", ondelete="SET NULL"), nullable=True)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(12), default="open")
    payload: Mapped[dict] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


@lru_cache
def engine():
    load_settings()
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        raise RuntimeError("Configure DATABASE_URL for Supabase PostgreSQL.")
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    if not url.startswith("postgresql+psycopg://"):
        raise RuntimeError("Only Supabase PostgreSQL is supported.")
    return create_engine(url, pool_pre_ping=True, connect_args={"connect_timeout": 10})


def session():
    return sessionmaker(bind=engine(), expire_on_commit=False)()
