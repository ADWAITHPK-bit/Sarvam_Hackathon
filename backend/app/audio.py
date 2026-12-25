from __future__ import annotations

import json
import math
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from app.config import ROOT, load_settings

MAX_BYTES = 10 * 1024 * 1024


class AudioError(ValueError):
    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


def binary(name: str) -> str:
    load_settings()
    configured = os.environ.get(f"{name.upper()}_PATH")
    if configured:
        if Path(configured).is_file():
            return configured
        raise AudioError("AUDIO_TOOL_MISSING")
    on_path = shutil.which(name)
    if on_path:
        return on_path
    candidates = sorted((ROOT / ".tools/ffmpeg").glob(f"*/bin/{name}.exe"))
    if len(candidates) == 1:
        return str(candidates[0])
    raise AudioError("AUDIO_TOOL_MISSING")


def run_audio(args: list[str]) -> str:
    try:
        completed = subprocess.run(args, capture_output=True, timeout=30, check=False)
    except subprocess.TimeoutExpired:
        raise AudioError("CONVERSION_TIMEOUT") from None
    if completed.returncode:
        # FFmpeg diagnostics can contain user paths; never propagate them publicly.
        raise AudioError("INVALID_AUDIO")
    return completed.stdout.decode("utf-8")


def probe(path: Path, *, require_duration: bool = True) -> dict:
    result = json.loads(run_audio([
        binary("ffprobe"), "-v", "error", "-show_streams", "-show_format",
        "-of", "json", str(path.resolve()),
    ]))
    audio = [s for s in result.get("streams", []) if s.get("codec_type") == "audio"]
    if len(audio) != 1:
        raise AudioError("INVALID_AUDIO")
    try:
        duration = float(result["format"]["duration"])
    except (KeyError, ValueError, TypeError):
        if require_duration:
            raise AudioError("INVALID_AUDIO") from None
        duration = None
    if duration is not None and (not math.isfinite(duration) or not 0 < duration <= 30):
        raise AudioError("AUDIO_TOO_LONG" if duration > 30 else "INVALID_AUDIO")
    return {**audio[0], "format": result["format"]["format_name"], "duration": duration}


def normalize(source: Path, destination: Path, *, allow_provider_wav: bool = False) -> dict:
    """Validate real streams, then normalize without trimming. WAV is internal-only."""
    if not source.is_file() or source.stat().st_size == 0:
        raise AudioError("INVALID_AUDIO")
    if source.stat().st_size > MAX_BYTES:
        raise AudioError("UPLOAD_TOO_LARGE")
    if source.resolve() == destination.resolve():
        raise AudioError("INVALID_AUDIO")
    # MediaRecorder's streaming WebM often has no duration header. Validate its
    # decoded PCM duration instead of rejecting an otherwise valid recording.
    info = probe(source, require_duration=False)
    formats = set(info["format"].split(","))
    codec = info.get("codec_name")
    accepted = (
        ("webm" in formats and codec == "opus")
        or ("mp4" in formats and codec == "aac")
        or ("ogg" in formats and codec == "opus")
        or (allow_provider_wav and "wav" in formats and codec == "pcm_s16le")
    )
    if not accepted:
        raise AudioError("UNSUPPORTED_AUDIO")
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="baatcheet-") as temp:
        output = Path(temp) / "normalized.wav"
        run_audio([
            binary("ffmpeg"), "-nostdin", "-v", "error", "-i", str(source.resolve()),
            "-vn", "-t", "31", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(output),
        ])
        # Bound decoding work at 31 seconds; anything above 30 is rejected.
        # Only complete recordings below the limit are copied to destination.
        normalized = probe(output)
        if (normalized["codec_name"], normalized["sample_rate"], normalized["channels"]) != (
            "pcm_s16le", "16000", 1,
        ):
            raise AudioError("INVALID_AUDIO")
        shutil.copyfile(output, destination)
    return normalized
