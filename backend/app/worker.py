"""Durable PostgreSQL sender jobs. Run separately from the API process."""
from __future__ import annotations

import argparse
import signal
import tempfile
import threading
import time
import uuid
from datetime import timedelta
from pathlib import Path

from sqlalchemy import delete, select, update

from app import storage
from app.audio import AudioError, normalize, probe
from app.dates import candidates
from app.db import Asset, DateRow, JobRow, MessageRow, now, session
from app.errors import AppError
from app.sarvam import ProviderError, SarvamPipeline

STOP = threading.Event()


def claim():
    with session() as db, db.begin():
        expired = db.scalars(select(JobRow).where(JobRow.state == "running", JobRow.lease_expires_at < now())
                             .with_for_update(skip_locked=True)).all()
        for row in expired:
            row.state = "failed"
            row.error = AppError("WORKER_INTERRUPTED", "Processing was interrupted. You can retry without recording again.", 503, True).envelope()["error"]
            message = db.get(MessageRow, row.message_id)
            if message and message.revision == row.revision:
                message.review_state = "failed"
        job = db.scalar(select(JobRow).where(JobRow.state == "queued").order_by(JobRow.created_at)
                        .with_for_update(skip_locked=True).limit(1))
        if job is None:
            return None
        job.state = "running"; job.lease_owner = uuid.uuid4(); job.lease_expires_at = now() + timedelta(seconds=60)
        return job.id, job.lease_owner


def owned_job(db, job_id, lease):
    job = db.scalar(select(JobRow).where(JobRow.id == job_id).with_for_update())
    if not job or job.state != "running" or job.lease_owner != lease or not job.lease_expires_at or job.lease_expires_at <= now():
        raise AppError("INVALID_STATE", "This job is no longer active.", 409)
    message = db.scalar(select(MessageRow).where(MessageRow.id == job.message_id).with_for_update())
    if not message or message.revision != job.revision:
        raise AppError("REVISION_CONFLICT", "This job belongs to an older message revision.", 409)
    return job, message


def checkpoint(job_id, lease, stage, fields=None):
    with session() as db, db.begin():
        job, message = owned_job(db, job_id, lease)
        job.stage = stage
        if fields:
            message.payload = {**message.payload, **fields}
        return {**message.payload}, message.owner_id, message.id, job.kind


def heartbeat(job_id, lease, stopped):
    while not stopped.wait(10):
        try:
            with session() as db, db.begin():
                db.execute(update(JobRow).where(JobRow.id == job_id, JobRow.lease_owner == lease,
                                                JobRow.state == "running", JobRow.lease_expires_at > now())
                           .values(lease_expires_at=now() + timedelta(seconds=60)))
        except Exception:
            # A lost database connection must not cause a blind competing worker claim.
            # Any expired lease is failed explicitly by the next claim pass.
            pass


def process(job_id, lease):
    stopped = threading.Event()
    beat = threading.Thread(target=heartbeat, args=(job_id, lease, stopped), daemon=True); beat.start()
    try:
        data, owner, message_id, kind = checkpoint(job_id, lease, "normalize")
        provider = SarvamPipeline()
        with tempfile.TemporaryDirectory(prefix="baatcheet-job-") as temp:
            folder = Path(temp)
            if kind == "outbound_review":
                if not data.get("transcript"):
                    with session() as db:
                        original = db.get(Asset, uuid.UUID(data["original_asset_id"]))
                        blob = storage.download(original.path)
                    raw, wav = folder / "original", folder / "normalized.wav"
                    raw.write_bytes(blob); normalize(raw, wav)
                    normalized_id = uuid.uuid4()
                    normalized_path = storage.upload(owner, message_id, normalized_id, wav.read_bytes(), "audio/wav")
                    with session() as db, db.begin():
                        job, message = owned_job(db, job_id, lease)
                        db.add(Asset(id=normalized_id, owner_id=owner, message_id=message_id,
                                     path=normalized_path, content_type="audio/wav"))
                        message.payload = {**message.payload, "normalized_asset_id": str(normalized_id)}
                    checkpoint(job_id, lease, "transcribe")
                    transcript = provider.transcribe(wav, "unknown", "codemix" if data["source_language"] == "auto" else "transcribe")
                    if len(transcript) > 1000:
                        raise AppError("PROVIDER_OUTPUT_INVALID", "The transcript is too long. Record a shorter message.", 502)
                    data, *_ = checkpoint(job_id, lease, "translate", {"transcript": transcript})
                if not data.get("target_text"):
                    checkpoint(job_id, lease, "translate")
                    target = data["transcript"] if data["source_language"] == "hi-IN" else provider.translate(data["transcript"], data["source_language"], "hi-IN")
                    data, *_ = checkpoint(job_id, lease, "back_translate", {"target_text": target})
                if not data.get("back_translation"):
                    checkpoint(job_id, lease, "back_translate")
                    back = provider.translate(data["target_text"], "hi-IN", "en-IN", stage="back_translate")
                    data, *_ = checkpoint(job_id, lease, "extract_dates", {"back_translation": back})
                found = candidates(data["transcript"], data["recorded_at"], data["recording_timezone"])
                with session() as db, db.begin():
                    job, message = owned_job(db, job_id, lease)
                    db.execute(delete(DateRow).where(DateRow.message_id == message.id))
                    for value in found:
                        db.add(DateRow(message_id=message.id, revision=message.revision, payload=value))
                    message.review_state = "needs_review"; job.state = "succeeded"; job.stage = "complete"
            elif kind == "outbound_audio":
                if data.get("approved_revision") is None:
                    raise AppError("REVIEW_REQUIRED", "Approve the current message before generating audio.", 409)
                checkpoint(job_id, lease, "synthesize")
                output = folder / "translated.wav"
                provider.speak(data["target_text"], output)
                probe(output)
                asset_id = uuid.uuid4()
                path = storage.upload(owner, message_id, asset_id, output.read_bytes(), "audio/wav")
                with session() as db, db.begin():
                    job, message = owned_job(db, job_id, lease)
                    if message.payload.get("approved_revision") != message.revision:
                        raise AppError("REVISION_CONFLICT", "The message changed before audio generation finished.", 409)
                    db.add(Asset(id=asset_id, owner_id=owner, message_id=message_id, path=path, content_type="audio/wav"))
                    message.payload = {**message.payload, "translated_asset_id": str(asset_id)}
                    message.review_state = "ready"; job.state = "succeeded"; job.stage = "complete"
            else:
                raise AppError("INVALID_STATE", "This worker does not support that job kind.", 409)
        print(f"job={job_id} state=succeeded", flush=True)
    except Exception as error:
        if isinstance(error, AppError):
            problem = error
        elif isinstance(error, ProviderError):
            retryable = error.status is None or error.status in [408, 429, 500, 502, 503, 504]
            problem = AppError("PROVIDER_FAILED", "The language service couldn’t finish this step.", 502, retryable,
                               details={"provider_request_id": error.request_id})
        elif isinstance(error, AudioError):
            problem = AppError(error.code, "This recording couldn’t be processed. Please record again.")
        else:
            problem = AppError("WORKER_INTERRUPTED", "Processing was interrupted. Please retry.", 503, True)
        with session() as db, db.begin():
            job = db.get(JobRow, job_id)
            if job and job.state == "running" and job.lease_owner == lease:
                job.state = "failed"; job.error = problem.envelope()["error"]
                message = db.get(MessageRow, job.message_id)
                if message and message.revision == job.revision:
                    message.review_state = "failed"
        print(f"job={job_id} state=failed code={problem.code}", flush=True)
    finally:
        stopped.set(); beat.join(timeout=2)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--once", action="store_true", help="Process one queued job, then exit")
    args = parser.parse_args()
    signal.signal(signal.SIGINT, lambda *_: STOP.set())
    signal.signal(signal.SIGTERM, lambda *_: STOP.set())
    while not STOP.is_set():
        claimed = claim()
        if claimed:
            process(*claimed)
        if args.once:
            return
        if not claimed:
            STOP.wait(1)


if __name__ == "__main__":
    main()
