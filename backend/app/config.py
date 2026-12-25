from __future__ import annotations

import json
import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]


def load_settings() -> dict:
    load_dotenv(ROOT / ".env", encoding="utf-8-sig", override=False)
    return json.loads((ROOT / "config/sarvam-models.json").read_text(encoding="utf-8"))


def api_key() -> str:
    load_settings()
    value = os.environ.get("SARVAM_API_KEY", "").strip()
    if not value:
        raise RuntimeError("SARVAM_API_KEY is required; live checks must not skip.")
    return value
