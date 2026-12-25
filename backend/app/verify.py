"""Real provider preparation and a human-review gate. No web-app behavior is claimed."""
from __future__ import annotations

import argparse
import hashlib
import html
import json
from datetime import datetime, timezone
from pathlib import Path

from app.audio import AudioError, binary, normalize, probe, run_audio
from app.config import ROOT, load_settings
from app.sarvam import ProviderError, SarvamPipeline

OUTPUT = ROOT / ".local/phase1"
EVIDENCE = ROOT / "docs/verification"
PROMPTS = ROOT / "frontend/public/prompts/hi"
REVIEW = EVIDENCE / "hindi-review.json"


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path: Path, value: dict):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def check_review() -> list[str]:
    """Validate the manually supplied review and its binding to exact generated artifacts."""
    if not REVIEW.is_file():
        return ["Hindi human-review record is missing."]
    review = json.loads(REVIEW.read_text(encoding="utf-8"))
    issues = []
    if review.get("status") != "approved" or not review.get("reviewer") or not review.get("reviewed_at"):
        issues.append("A fluent Hindi reviewer must approve all prompts and sample translations.")
    report_path = EVIDENCE / "phase1-report.json"
    if not report_path.is_file():
        return issues + ["No real provider verification report exists."]
    report = json.loads(report_path.read_text(encoding="utf-8"))
    expected = report.get("review_artifacts", [])
    if report.get("technical_status") != "passed" or not expected:
        issues.append("Real Hindi pipeline verification is incomplete.")
    if review.get("artifacts") != expected:
        issues.append("Human review does not cover the current artifacts.")
    for item in expected:
        path = ROOT / item["path"]
        if not path.is_file() or digest(path) != item["sha256"]:
            issues.append(f"Missing or changed review artifact: {item['path']}")
    return issues


def render_review(report: dict):
    def audio(relative: str) -> str:
        path = ROOT / relative
        # review.html sits under .local/phase1; paths must work when opened locally.
        import os
        src = Path(os.path.relpath(path, OUTPUT)).as_posix()
        return f'<audio controls preload="none" src="{html.escape(src, quote=True)}"></audio>'

    sections = []
    for sample in report["samples"]:
        sections.append(f'<section><h2>Sample data: {html.escape(sample["id"])}</h2>'
                        '<p>AI-generated test speech. This is not a real family recording or an accuracy claim.</p>'
                        + audio(sample["audio"]))
        for key in ["script", "transcript", "translation", "back_translation"]:
            sections.append(f'<p><b>{html.escape(key)}</b>: {html.escape(sample[key])}</p>')
        sections.append('<p>Check names, numbers, dates, negation and whether the audio matches the script.</p></section>')
    for prompt in report["prompts"]:
        sections.append(f'<section><h2>Fixed Hindi prompt: {html.escape(prompt["id"])}</h2>'
                        f'<p lang="hi">{html.escape(prompt["script"])}</p>' + audio(prompt["path"]) + '</section>')
    sections.append('<section><h2>AI-generated topics and quote translations</h2><pre>' +
                    html.escape(json.dumps(report["topics"], ensure_ascii=False, indent=2)) + '</pre></section>')
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "review.html").write_text(
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
        '<title>BaatCheet Hindi review — sample data</title><style>'
        'body{font:20px/1.6 system-ui;max-width:850px;margin:40px auto;padding:20px;background:#fffaf3;color:#172c28}'
        'section{border:1px solid #c7d5cd;padding:24px;margin:24px 0;border-radius:16px}'
        'audio{width:100%}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>'
        '<h1>BaatCheet: Hindi review</h1><p>Technical API evidence; human review is pending. '
        'Listen to every prompt and sample, and report corrections before approval.</p>' + ''.join(sections) + '</html>',
        encoding="utf-8",
    )


def prepare() -> dict:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    report = {"recorded_at": utc_now(), "is_seed": True, "sample_label": "Sample data",
              "technical_status": "running", "gate_status": "blocked", "models": load_settings(),
              "samples": [], "prompts": [], "events": [], "review_artifacts": []}
    stage = "audio_tool_preflight"
    pipeline = None
    try:
        for tool in ["ffmpeg", "ffprobe"]:
            run_audio([binary(tool), "-version"])
        stage = "provider_configuration"
        pipeline = SarvamPipeline()
        sample_specs = [
            ("english", "Dadi, Ravi's exam is on 15 March. He is not going tomorrow.", "en-IN", "en-IN"),
            ("hindi", "मेरा स्कैन शुक्रवार को है। रवि की परीक्षा 15 मार्च को है। वह कल नहीं जा रहा है।", "hi-IN", "hi-IN"),
            ("hinglish", "दादी, Ravi का exam 15 March को है। वह कल नहीं जा रहा है।", "hi-IN", "hinglish"),
        ]
        for sample_id, script, language, voice_id in sample_specs:
            stage = f"{sample_id}_synthesis"
            raw = OUTPUT / f"{sample_id}.wav"
            pipeline.speak(script, raw, language, voice=pipeline.config["voices"][voice_id])
            normalized = OUTPUT / f"{sample_id}-normalized.wav"
            normalize(raw, normalized, allow_provider_wav=True)
            stage = f"{sample_id}_transcription"
            transcript = pipeline.transcribe(normalized, "unknown", "codemix" if sample_id == "hinglish" else "transcribe")
            source = "auto" if sample_id == "hinglish" else language
            target = "en-IN" if language == "hi-IN" else "hi-IN"
            stage = f"{sample_id}_translation"
            translation = pipeline.translate(transcript, source, target)
            back = pipeline.translate(translation, target, language, stage="back_translate")
            report["samples"].append({
                "id": sample_id, "is_seed": True, "script": script,
                "audio": raw.relative_to(ROOT).as_posix(), "transcript": transcript,
                "translation": translation, "back_translation": back,
                "audio_probe": probe(normalized),
            })
        stage = "hindi_topic_extraction"
        report["topics"] = pipeline.topics(report["samples"][1]["transcript"], "hi-IN")
        if not report["topics"]["topics"]:
            raise ValueError("The known open-topic fixture returned no verified topic; review required.")
        stage = "fixed_hindi_prompts"
        scripts = json.loads((ROOT / "backend/app/hindi_prompts.json").read_text(encoding="utf-8"))
        for prompt in scripts["prompts"]:
            path = PROMPTS / f'{prompt["id"]}.wav'
            pipeline.speak(prompt["script"], path)
            info = probe(path)
            report["prompts"].append({**prompt, "path": path.relative_to(ROOT).as_posix(),
                                      "duration_seconds": info["duration"], "sha256": digest(path)})
        report["events"] = pipeline.events
        report["technical_status"] = "passed"
        report["blockers"] = ["Awaiting fluent Hindi human review; later build phases remain blocked."]
        # Hash scripts, samples, config and output text as well as prompt audio, binding sign-off to this run.
        write_json(OUTPUT / "sample-results.json", {"samples": report["samples"], "topics": report["topics"]})
        artifact_paths = [ROOT / "config/sarvam-models.json", ROOT / "backend/app/hindi_prompts.json",
                          OUTPUT / "sample-results.json"]
        artifact_paths += [ROOT / sample["audio"] for sample in report["samples"]]
        artifact_paths += [ROOT / prompt["path"] for prompt in report["prompts"]]
        report["review_artifacts"] = [
            {"path": path.relative_to(ROOT).as_posix(), "sha256": digest(path)} for path in artifact_paths
        ]
        write_json(PROMPTS / "manifest.json", {"version": scripts["version"], "language": "hi-IN",
                   "review_status": "pending", "prompts": report["prompts"]})
        # Generating new audio invalidates any earlier approval; never carry sign-off over to changed artifacts.
        write_json(REVIEW, {"status": "pending", "reviewer": None, "reviewed_at": None,
                            "artifacts": report["review_artifacts"], "notes": []})
        render_review(report)
    except (ProviderError, AudioError, ValueError, RuntimeError) as error:
        report["technical_status"] = "failed"
        report["failed_stage"] = stage
        report["error"] = {"code": getattr(error, "code", "PROVIDER_FAILED" if isinstance(error, ProviderError) else "GATE_BLOCKED"),
                           "status": getattr(error, "status", None), "request_id": getattr(error, "request_id", None)}
        report["blockers"] = [f"Phase one failed at {stage}; stop and report. No fallback was used."]
        if pipeline:
            report["events"] = pipeline.events
        write_json(EVIDENCE / "phase1-report.json", report)
        raise RuntimeError(f"Hindi gate blocked at {stage}; see docs/verification/phase1-report.json") from None
    write_json(EVIDENCE / "phase1-report.json", report)
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-review", action="store_true", help="No API calls; validate the current human-review record")
    args = parser.parse_args()
    if not args.check_review:
        try:
            report = prepare()
        except RuntimeError as error:
            print(str(error))
            return 1
        print(f'Real provider preparation passed: {len(report["events"])} API calls. Human review is still required.')
        print(f'Review page: {OUTPUT / "review.html"}')
    issues = check_review()
    if issues:
        print("GATE BLOCKED: " + " ".join(issues))
        return 1
    print("Hindi gate passed: technical evidence and current human approval verified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
