# Fixed Hindi prompt review

Status: **pending**. No fluent-speaker approval has been recorded.

Scripts live in `backend/app/hindi_prompts.json`. Run the real Hindi preparation from `backend/`:

```powershell
..\.venv\Scripts\python.exe -m app.verify
```

This spends Sarvam credits to generate real sample speech and fixed prompts, verifies audio with FFprobe, and writes a local `.local/phase1/review.html` page plus a versioned prompt manifest. An exit code of 1 while awaiting human review is expected and keeps the hard gate closed. Never interpret synthetic TTS-to-STT checks as real-person speech accuracy.

The fluent reviewer must listen to every asset, check the Hindi scripts, translations, back-translations, names, numbers, dates and negation, and report corrections. Only after explicit approval may the review record's `status`, `reviewer` and `reviewed_at` be filled with actual details. Its `artifacts` hashes must remain bound to the reviewed output. Regeneration invalidates the previous review.

Check the current review without generating new audio or spending credits:

```powershell
..\.venv\Scripts\python.exe -m app.verify --check-review
```

Only phase-one technical checks plus recorded human approval permit phase two. Tamil remains disabled until the full Hindi flow passes.
