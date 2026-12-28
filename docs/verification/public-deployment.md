# Public deployment — 28 December 2026

App: https://baatcheet-qeu0.onrender.com/

The existing app was deployed to one Render Free Docker web service, with 0.1 CPU and 512 MB memory. No paid plan, persistent disk, new database, payment method or Sarvam credit purchase was added. Existing Supabase and Sarvam credentials were entered in the service's private environment settings with the user's explicit authorization. The temporary local transfer file was removed.

- Service: `srv-dcp4rk3tqb8s739p4vd0`.
- First deployment: `dep-dcp4rkrtqb8s739p50s0`.
- Application commit: `c4632f2bc4c41f5adbf5b7f32d57126761ff6a70`.
- Render reported Live after a 2 minute 11 second rollout.
- HTTPS `/`, `/api/health` and `/healthz`: 200.
- Anonymous `/api/family`: 401.

## Verification results

Public browser tests use disposable accounts and explicitly synthetic audio. An initial 23-check run passed 22 checks; the Hindi recipient contract failed when its synthetic hash was inserted after an empty-card navigation. The fixture was changed to navigate directly to its complete synthetic link, matching recipient navigation. The corrected eleven-locale run passed all 11 checks in 1.1 minutes. Together with the other 12 checks from the initial run, 23 distinct public checks have passed. These include real password authentication, session persistence, password settings, protected APIs, family languages, search, desktop/mobile presentation, phone form-factor navigation, static spoken prompts, revoked recipient states and controlled offline recovery. Locale and selected UI error checks use explicit contract stubs. The complete live family-loop browser check also passed in 5.6 minutes, bringing the public total to 24 distinct browser checks. It used the cloud worker with no local worker running and exercised real MediaRecorder capture from synthetic audio, transcription, translation, editable review/back-translation, undated date decisions, approval and synthesis, original/translated playback, saved-note persistence, layout switching, unsaved-work protection, offline recovery, private sharing, no-login Hindi recipient playback, microphone-denied recovery, reply recording/translation/audio, grounded topics, edit/keep-open/followed-up/reopen, call preparation, card revocation and durable message/reply/audio deletion. Synthetic users and assets were cleaned up. No real phone call was placed.

## Remaining limits

Supabase's Site URL is now `https://baatcheet-qeu0.onrender.com/`. Exact allowed redirects include that URL and `http://localhost:3000/`. The dashboard confirmed both saved entries and the existing Free plan. After the user completed dashboard sign-in, a real generated confirmation link was redeemed without sending an email: Supabase returned 303 to the public app with a valid session fragment. The browser callback/session-cleanup check also passed. Actual inbox delivery and human clicking of an email remain untested; password login avoids the email-send quota.

Browser phone emulation is not a physical Android/iPhone microphone test. Native share sheets, phone calls and native-speaker translation/audio quality need human checks. Earlier eleven-language provider/API checks were local; recipient locale contracts do not establish cloud voice quality for every language pair.

Free services sleep after inactivity, pausing the cohosted worker until the next request wakes the app. The first visit may be slow. Real AI processing uses the user's existing free/hackathon credits; no recharge or unlimited free AI is promised. When credits are exhausted, processing may fail until credits are available. No purchase is authorized.

## Evidence

Structured results: [public-deployment-results.json](public-deployment-results.json). Labelled synthetic screenshots from the public live flow are in [public-deployment/](public-deployment/). The application runtime is unchanged from the tested deployment commit; subsequent repository documentation/test-fixture updates do not require a service rebuild.
