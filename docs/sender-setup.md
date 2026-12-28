# Recording and message review setup

The Next.js interface and authenticated FastAPI routes have passed real hosted Supabase/backend and browser sender acceptance tests. A new installation still needs the configuration and migrations below; email-code delivery and human usability review are separate checks.

## Supabase configuration

Use a dedicated hosted development project. Keep the chosen infrastructure: Supabase Auth email OTP, Supabase PostgreSQL and a private `family-audio` Storage bucket. Docker/local Supabase is also supported for the same services, but no SQLite or guest-auth fallback exists.

In the Supabase dashboard, enable email sign-in. The app accepts the default email confirmation/sign-in link and an optional numeric code. To send a code, customize the **Magic Link** email template to display `{{ .Token }}`. Configure **Authentication → URL Configuration → Site URL** to match the running frontend. For ordinary local testing, use `http://localhost:3000/`. Add other frontend origins you use, such as `http://127.0.0.1:3100/`, to the allowed redirect URLs. The frontend explicitly requests a return to its current origin; Supabase may fall back to the configured Site URL when that return address is not allowed. Use production email delivery settings before a public launch.

Open email links on the same computer as the local app. If a confirmation opens `localhost:3000` but the app is only listening on port 3100, it cannot reach the app. Start the frontend on port 3000, then refresh the failed confirmation tab; request a fresh email if the link expired. Do not paste confirmation URLs containing sign-in credentials into logs or chat. See [the verified redirect fix](verification/auth-redirect-results.md).

Add these values to the **root `.env`**, preserving the existing Sarvam key:

```dotenv
SARVAM_API_KEY=your-existing-server-side-key
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-public-project-key
SUPABASE_SECRET_KEY=your-server-only-secret-or-service-role-key
DATABASE_URL=postgresql://postgres.your-project:YOUR_PASSWORD@YOUR_SESSION_POOLER_HOST:5432/postgres?sslmode=require
CORS_ORIGINS=http://127.0.0.1:3000,http://localhost:3000
FRONTEND_ORIGIN=http://127.0.0.1:3000
```

Copy the actual connection URL from Supabase's Connect panel; URL-encode special characters in its password. Use the session pooler URL when direct IPv6 connectivity is unavailable. Keep database credentials and secret keys out of chat, browser settings and Git. The frontend does not need them.

In **`frontend/.env.local`**:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-public-project-key
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
```

## Start the services

For this already-configured Windows workspace, double-click [Start-BaatCheet.cmd](../Start-BaatCheet.cmd). It keeps the frontend, API and worker running independently of the chat terminal. Use [the local preview guide](local-preview.md) for startup, status and stopping. The separate terminal commands below are useful for development and debugging; use one startup method at a time.

From the repository root, install the Python package and apply the migration to your dedicated project:

```powershell
.\.venv\Scripts\python.exe -m pip install -e './backend[test]'
Set-Location backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

The migrations create sender tables, enable row-level security and create the private audio bucket. The second migration explicitly grants authenticated read access under RLS and service-role access, so setup also works when automatic Data API grants are disabled. They must run against Supabase, whose Auth and Storage schemas already exist. Backend writes use the private database connection; every API route verifies the Supabase user and checks resource ownership.

In a second terminal, from `backend/`:

```powershell
..\.venv\Scripts\python.exe -m app.worker
```

In a third terminal, from `frontend/`:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open `http://127.0.0.1:3000`. Sign in with your email code, add a family member, consent to processing, record a message, and choose **Translate & review**. Check all three text views. Saving either text creates a new revision and invalidates previous approval/audio. Confirm each detected date or choose **Leave undated**, acknowledge the back-translation, and generate the Hindi audio.

The recorder stops just before 30 seconds to allow for encoder padding. Streaming WebM recordings may lack a duration header: the backend measures the decoded 16 kHz mono PCM WAV instead. Decoding is bounded at 31 seconds, and anything above 30 seconds is rejected; accepted recordings are complete. Private playback is authorized through the API, not public bucket URLs. Private recipient cards, replies, Family Thread, calling preparation and deletion are implemented; see [the family-loop guide](family-loop.md) for their behavior and verification.

## Verification

Local rules and real audio conversion tests:

```powershell
# From backend/
..\.venv\Scripts\python.exe -m pytest tests/unit -q
```

Real Supabase and Sarvam acceptance gate, using an isolated migrated test project:

```powershell
$env:BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS='1'
..\.venv\Scripts\python.exe -m pytest tests/acceptance/test_sender.py -q
```

This creates two clearly synthetic test accounts, runs real database/storage/auth and provider calls, verifies ownership, idempotency, date decisions, edit invalidation and approved audio, then cleans up those test accounts and their objects. It requires the labelled synthetic `.local/phase1/english.wav` fixture. Missing prerequisites fail explicitly. Do not run it against a project with unrelated queued jobs.

Browser checks from `frontend/`:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:e2e -- interface.spec.ts
```

These checks cover the actual empty page, sign-in boundary, dialog behavior and mobile layout. They never inject a fake session or mock the API and do not substitute for the authenticated sender gate. The full browser sender test additionally requires the real Supabase connection; its status is recorded separately in `docs/verification/phase2-results.md`.

With the API and worker running, test the full browser sender against a stable built preview (replace the URL with your running frontend):

```powershell
$env:BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS='1'
$env:BAATCHEET_WEB_URL='http://127.0.0.1:3100'
npm.cmd run test:e2e -- sender.spec.ts
```

This verifies a real temporary Supabase session and uses a labelled synthetic WAV as Chromium's microphone input. It does not test email delivery. Cleanup errors fail explicitly. Do not run the backend acceptance test concurrently with an external worker: that test controls its own queue processing.


## Sharing and recipient replies

Migration `0003_cards_topics` is required for the new routes. Run `alembic upgrade head` with the API/worker stopped, then restart both so they use the current models and job kinds.

`FRONTEND_ORIGIN` must match the frontend URL used by recipients. For a preview on port 3100, set it to `http://127.0.0.1:3100` and include that origin in `CORS_ORIGINS`. For a public deployment, use its HTTPS origin. Never paste a real private card link into public demo material.

Open an approved outbound note, enter your display name, and create a private link. The recipient uses `/card` with the fragment capability; there is no recipient login. After they send a Hindi reply, refresh Saved voice notes or Family Thread to find the English translation and suggested follow-ups.

The API supports DELETE and the `X-Card-Token` header for the recipient flow. Keep access logs that might record capability headers disabled. The recipient route uses no-referrer/no-store behavior and stores its token in per-tab session storage, with a visible fallback when storage is blocked.

For real backend lifecycle verification, stop the external worker and run:

```powershell
# backend/
$env:BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS='1'
..\.venv\Scripts\python.exe -m pytest tests/unit tests/acceptance/test_cards.py -q -s
```

Restart the worker before browser testing. The expanded `sender.spec.ts` now covers the recipient reply, Family Thread, call preparation, revocation and deletion as well as the original sender/mobile-saved-notes journey. Human email delivery, actual phone calls, device accessibility and translation accuracy remain separate checks.

## Password login for repeat testing

Password sign-in is the default and uses the same real Supabase sessions without requesting email. See [the local testing login and password setup](password-sign-in.md). The local provisioning script uses server credentials only and keeps its generated login in ignored `.local/test-signin.json`; no browser/admin bypass is exposed.
