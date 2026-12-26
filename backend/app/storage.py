import os
import uuid

import httpx
from supabase import ClientOptions, create_client

from app.config import load_settings
from app.errors import AppError


def credentials():
    load_settings()
    url, key = os.environ.get("SUPABASE_URL", ""), os.environ.get("SUPABASE_SECRET_KEY", "")
    if not url or not key:
        raise AppError("SERVICE_NOT_CONFIGURED", "Supabase storage is not configured yet.", 503)
    return url.rstrip("/"), key


def object_request(method, path, **kwargs):
    url, key = credentials()
    try:
        client = create_client(url, key, options=ClientOptions(persist_session=False, auto_refresh_token=False))
        bucket = client.storage.from_("family-audio")
        if method == "POST":
            bucket.upload(path, kwargs["content"], {"content-type": kwargs["headers"]["Content-Type"], "upsert": "true"})
            return None
        return bucket.download(path)
    except Exception:
        raise AppError("STORAGE_FAILED", "Audio storage is temporarily unavailable.", 502, True) from None


def upload(owner: uuid.UUID, message: uuid.UUID, asset: uuid.UUID, data: bytes, content_type: str) -> str:
    path = f"{owner}/{message}/{asset}"
    object_request("POST", path, content=data, headers={"Content-Type": content_type, "x-upsert": "true"})
    return path


def download(path: str) -> bytes:
    return object_request("GET", path)


def remove(paths: list[str]):
    if not paths:
        return
    url, key = credentials()
    try:
        client = create_client(url, key, options=ClientOptions(persist_session=False, auto_refresh_token=False))
        client.storage.from_('family-audio').remove(paths)
    except Exception:
        raise AppError('STORAGE_FAILED', 'Audio deletion could not finish. Please retry cleanup.', 502, True) from None
