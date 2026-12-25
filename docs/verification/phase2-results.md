# Recording/review verification

Run date: **2026-12-25**.

Status: **automated hosted backend and browser sender gates passed**. Email-code delivery and human usability review remain pending.

## Passed checks

- Backend local tests: **33 passed**. These include real browser-container conversion, streaming WebM without a duration header, overlong/oversized rejection, quote grounding, dates, input validation, anonymous sender/media rejection and error redaction.
- Frontend TypeScript check: **passed**.
- Next.js production build: **passed**.
- Playwright `interface.spec.ts`: **2 passed**, checking the actual empty page, disabled upload, sign-in/setup dialog, Escape behavior and mobile overflow. These tests use no fake API responses or fabricated sessions.
- Manual browser inspection: the built desktop page renders and the setup dialog explains the missing connection. No family profiles or message history are invented.
- Hosted database TLS connection and Alembic `upgrade head`: **passed**, including explicit Data API grants under RLS and the private `family-audio` bucket.
- `tests/acceptance/test_sender.py`: **1 passed in 133.02 seconds**, against real Supabase and Sarvam. It verifies two real synthetic accounts, owner isolation, private media, idempotency/conflicts, revision invalidation, date decisions and approved audio.
- Playwright `sender.spec.ts`: **1 passed in approximately 2 minutes** against the production preview, real API and durable worker. It records synthetic microphone audio in Chromium, uploads, reviews transcript/Hindi/back-translation, edits the source, checks revision 2, leaves a detected date intentionally unresolved, approves and loads the private Hindi audio for playback. Cleanup succeeded.

All acceptance speech and accounts are explicitly synthetic. A real verified Supabase session is inserted for the browser test; email delivery and OTP entry are not exercised. Provider success does not measure linguistic accuracy on real family recordings.

An earlier browser test failed because a JavaScript chunk returned HTTP 500 while the production build was being replaced during a concurrent test run. The stable built preview was restarted and both tests passed. Do not rebuild the same output directory while testing a running production instance.

## Failures found and corrected

- Initial backend acceptance was blocked by missing configuration, then OTP verification failed with a deprecated verification type. Configuration is now present and verification uses `email`; cleanup also covers failures before fixture setup completes.
- A browser recording was rejected because MediaRecorder WebM omitted its duration header. Validation now measures decoded PCM duration. A regression test accepts a short headerless stream and rejects an overlong one, without returning a truncated recording.
- One browser run used an older worker and failed audio processing; both API and worker were restarted with the fix before the passing run. Another development-server run timed out adding a profile; the final gate used the stable production preview.

Pending verification: actual email delivery/OTP entry and a human microphone/review walkthrough.

Use the dedicated-project instructions in [sender setup](../sender-setup.md). The owner selected hosted Supabase; Docker has not been started. Service secrets belong in ignored environment files, never in the repository or chat.

## Implemented boundary

This milestone covers outbound recording and review. Voice-card sharing, recipient replies, Family Thread endpoints, the 20-case language evaluation and public deployment are later phases. This is not a Shipped submission or a publicly usable app. Tamil remains blocked until the full Hindi flow passes.
