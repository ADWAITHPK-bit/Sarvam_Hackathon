from pathlib import Path

import pytest

from app.audio import AudioError, binary, normalize, probe, run_audio


def fixture_audio(path: Path, codec: str, duration=1):
    # Explicit synthetic silence tests container conversion only, never speech accuracy.
    run_audio([binary("ffmpeg"), "-nostdin", "-v", "error", "-f", "lavfi", "-i",
               "anullsrc=r=48000:cl=stereo", "-t", str(duration), "-c:a", codec, str(path)])


@pytest.mark.parametrize("extension,codec", [("webm", "libopus"), ("mp4", "aac"), ("ogg", "libopus")])
def test_real_browser_container_normalization(tmp_path, extension, codec):
    source = tmp_path / f"sample.{extension}"
    fixture_audio(source, codec)
    info = normalize(source, tmp_path / "normalized.wav")
    assert (info["codec_name"], info["sample_rate"], info["channels"]) == ("pcm_s16le", "16000", 1)


def test_wav_is_not_accepted_as_browser_input(tmp_path):
    source = tmp_path / "internal.wav"
    fixture_audio(source, "pcm_s16le")
    with pytest.raises(AudioError, match="UNSUPPORTED_AUDIO"):
        normalize(source, tmp_path / "out.wav")
    normalize(source, tmp_path / "out.wav", allow_provider_wav=True)


def test_container_is_checked_instead_of_extension(tmp_path):
    source = tmp_path / "not-webm.wav"
    fixture_audio(source, "pcm_s16le")
    renamed = source.rename(tmp_path / "pretending.webm")
    with pytest.raises(AudioError, match="UNSUPPORTED_AUDIO"):
        normalize(renamed, tmp_path / "out.wav")


def test_overlong_audio_is_rejected_without_trimming(tmp_path):
    source = tmp_path / "overlong.wav"
    fixture_audio(source, "pcm_s16le", 31)
    with pytest.raises(AudioError, match="AUDIO_TOO_LONG"):
        normalize(source, tmp_path / "out.wav", allow_provider_wav=True)
    assert not (tmp_path / "out.wav").exists()


def test_oversize_upload_is_rejected_before_decode(tmp_path):
    source = tmp_path / "huge.webm"
    with source.open("wb") as file:
        file.truncate(10 * 1024 * 1024 + 1)
    with pytest.raises(AudioError, match="UPLOAD_TOO_LARGE"):
        normalize(source, tmp_path / "out.wav")


def test_corrupt_audio_is_rejected(tmp_path):
    source = tmp_path / "corrupt.webm"
    source.write_bytes(b"not audio")
    with pytest.raises(AudioError, match="INVALID_AUDIO"):
        probe(source)


@pytest.mark.parametrize("duration", [1, 32])
def test_streaming_webm_without_duration_header(tmp_path, duration):
    source = tmp_path / "stream.webm"
    run_audio([binary("ffmpeg"), "-nostdin", "-v", "error", "-f", "lavfi", "-i",
               "anullsrc=r=48000:cl=stereo", "-t", str(duration), "-c:a", "libopus",
               "-live", "1", str(source)])
    assert probe(source, require_duration=False)["duration"] is None
    destination = tmp_path / "out.wav"
    if duration > 30:
        with pytest.raises(AudioError, match="AUDIO_TOO_LONG"):
            normalize(source, destination)
        assert not destination.exists()
    else:
        assert 0 < normalize(source, destination)["duration"] < 2
