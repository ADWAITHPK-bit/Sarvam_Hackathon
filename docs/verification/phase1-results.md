# Phase-one verification results

Run timestamp: 2026-12-25T10:04:42.727631+00:00

- Local tests: **17 passed** (`python -m pytest tests/unit -q`).
- Provider API calls: **25 succeeded**, across four pinned model candidates.
- Real provider test: **passed**; English, Hindi and Hinglish synthetic speech, translation/back-translation, Hindi topic quotes/translations and ten fixed prompt assets were generated.
- Human review test: **failed, pending approval**. The combined live suite exited 1 with **1 passed, 1 failed**. This is a real blocking result, not a completed phase-one gate.
- All three recordings are **labelled AI-generated sample data**. TTS-to-STT checks do not measure accuracy on real people or certify support for family recordings.
- Original topic quotes matched their source transcript. All extracted date expressions retain `resolved_date: null` and `status: pending`.

## Review limitations observed in this run

The provider translated ambiguous Hindi “कल” as “tomorrow”, and a suggested question repeated that interpretation. This is an AI interpretation, not a confirmed calendar date. The future review UI must require the sender to confirm or leave dates unresolved before using a date for reminders; the human reviewer should flag misleading question wording too.

One topic question asks when a scan is scheduled even though its quote already says Friday. Another topic title interprets “not going” as absence from an event. Exact quote matching does not establish that a title or question is useful or faithful. These outputs need human review; no perfect-accuracy claim is made.

## Human review required

The project owner explicitly approved the current assets in chat on 2026-12-25T10:21:33.772011+00:00. The approval and exact artifact hashes are recorded in `hindi-review.json`. The initial live-suite failure above is retained as historical evidence; the approved recorded-evidence gate is checked separately. Open `.local/phase1/review.html`, listen to every sample and prompt, and check meaning, names, numbers, negation, ambiguous dates and instruction clarity. Record corrections before approval. Do not change the pending status to approved without actual explicit reviewer sign-off.

## Reproduce

From `backend/`, run:

```powershell
..\.venv\Scripts\python.exe -X utf8 -m pytest tests/unit -q
..\.venv\Scripts\python.exe -X utf8 -m pytest tests/integration/test_sarvam_gate.py -m live --strict-markers -q
```

The second command makes fresh paid API calls and creates new review artifacts. It will remain nonzero while human sign-off is missing. No phases beyond phase one have been implemented; Tamil is disabled.

## Current gate status

Human Hindi approval is recorded. `app.verify --check-review` and the explicitly recorded-evidence test suite validate the approved run without generating new audio. Phase two is now unblocked. Additional languages remain untested and disabled.
