# Recording/review verification

Status: **interface and sender backend implemented; real Supabase integration gate pending**.

## Passed checks

- Backend local tests: **31 passed**. These include real browser-container audio conversion, quote grounding, conservative date handling, input validation, anonymous sender/media rejection and error redaction. They do not certify the hosted Supabase configuration.
- Frontend TypeScript check: **passed**.
- Next.js production build: **passed**.
- Playwright `interface.spec.ts`: **2 passed**, checking the actual empty page, disabled upload, sign-in/setup dialog, Escape behavior and mobile overflow. These tests use no fake API responses or fabricated sessions.
- Manual browser inspection: the built desktop page renders and the setup dialog explains the missing connection. No family profiles or message history are invented.

An earlier browser test failed because a JavaScript chunk returned HTTP 500 while the production build was being replaced during a concurrent test run. The stable built preview was restarted and both tests passed. Do not rebuild the same output directory while testing a running production instance.

## Blocked checks

`tests/acceptance/test_sender.py` was attempted and failed at setup because `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `DATABASE_URL` are not configured. No mock fallback was used. The real browser `sender.spec.ts` also requires this connection, a running API/worker and the labelled synthetic audio fixture; it has not passed yet.

Pending verification: real hosted email OTP, migrated PostgreSQL tables, owner isolation against real sessions, private object storage, durable job execution, revision conflicts, idempotent requests, date decisions and approved audio playback through the UI.

Use the dedicated-project instructions in [sender setup](../sender-setup.md). The owner selected hosted Supabase; Docker has not been started. Service secrets belong in ignored environment files, never in the repository or chat.

## Implemented boundary

This milestone covers outbound recording and review. Voice-card sharing, recipient replies, Family Thread endpoints and public deployment are later phases. This is not a Shipped submission or a verified publicly usable application.
