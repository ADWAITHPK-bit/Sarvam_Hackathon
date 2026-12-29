# Developer handover — 29 December 2026

Start with [the current README](../README.md), then inspect Git status and remote changes before editing. Preserve unrelated files and keep credentials out of commits, logs and chat output.

## Current release

- App: https://baatcheet-qeu0.onrender.com/
- Demo: https://baatcheet-qeu0.onrender.com/demo
- Repository: https://github.com/ADWAITHPK-bit/Sarvam_Hackathon
- The last verified runtime release was `67fd90d`, published on 28 December. Later recorded commits updated documentation. Verify the current hosted release before deploying.
- Render auto-deploy was disabled. A Git push does not necessarily update the running service.
- The service includes Next.js, FastAPI, a durable Python worker and FFmpeg. Supabase stores authentication, records and private audio.

## Completed functionality

Family/language setup; recording with consent and preview; real transcription, translation and back-translation; editable review and date decisions; revision-based approval and audio generation; saved notes; private cards and no-login replies; grounded Family Thread topics and manual follow-up; call preparation; revocation and durable deletion. Mobile and desktop share one app and data model. The public video demonstrates the existing flow with synthetic data.

## Important implementation files

| File or directory | Purpose |
| --- | --- |
| `frontend/AGENTS.md` | Frontend-specific instructions; also read relevant installed Next.js documentation before changes |
| `frontend/src/app/page.tsx` | Sender workspace |
| `frontend/src/app/card/page.tsx` | Recipient card and reply flow |
| `frontend/src/app/demo/` | Public video watch page |
| `frontend/src/components/SignInDialog.tsx` | Password/email sign-in and password settings |
| `frontend/src/components/FamilyTools.tsx` | Sharing, Family Thread and call preparation |
| `frontend/src/hooks/useRecorder.ts` | Browser recording |
| `frontend/src/lib/api.ts` | Authenticated sender API client |
| `frontend/tests/` | Browser checks; read each test's real-service or stubbed scope |
| `backend/app/main.py` | Main API routes and authentication |
| `backend/app/family_routes.py` | Cards, replies, topics and deletion |
| `backend/app/worker.py` | Durable processing worker |
| `backend/app/db.py` and `backend/migrations/` | Models and database migrations |
| `backend/tests/` | Unit and acceptance checks |
| `config/languages.json` | Shared language catalog |
| `config/sarvam-models.json` | Pinned models and voice configuration |
| `scripts/local-app.mjs` | Local service launcher |
| `scripts/production-app.mjs`, `Dockerfile`, `render.yaml` | Hosted runtime and deployment |

## Verification boundaries

Earlier evidence records 64 unit checks, eleven-language provider/API matrices and 24 distinct public browser checks. Some browser contracts use explicit stubs. The full cloud voice flow was verified for English–Hindi; the earlier matrix covers English with each enabled language. Do not claim every language pair, physical-phone behavior or native-speaker quality has been verified.

Read [public verification](verification/public-deployment.md), [multilingual evidence](verification/chat-multilingual-results.md) and [demo results](verification/demo-video-results.json). A read-only availability recheck is separate from a full authenticated or AI-pipeline test.

## Priorities

1. Physical Android/iPhone microphone, playback and native sharing checks.
2. Native-speaker review, including the shared Malayalam/Odia voice personas.
3. Older-adult usability and broader consented conversation evaluation.
4. Actual email delivery and a human confirmation/recovery journey.
5. Sleep/wake and restart behavior with queued work on free hosting.

## Operational constraints

- Free services only. Do not add payment methods, upgrade plans, buy credits or enable automatic recharge.
- Real Sarvam calls consume credits. Avoid unnecessary live-suite reruns.
- Render idle sleep pauses the cohosted worker; data remains in Supabase.
- Keep `.env`, `frontend/.env.local`, private test credentials and raw capture/session metadata untracked. Never publish private card capabilities.
- Use synthetic test data and clean up only data created by the test. Preserve the owner's persistent test login.
- Do not run a local worker during a test intended to verify cloud-worker processing.
- Check local service status before starting duplicates; Docker Desktop is not required to use the public app.
- Do not submit hackathon forms or publish social posts without explicit instruction. Final-submission and official leaderboard approval are not established by repository changes.

The historical [project specification](../PROJECT-SPEC.md) includes proposed contracts and older milestones. Use current code and verification records to establish implemented behavior.
