# Chat redesign and eleven-language integration

The owner requested a sender interface matching their dark chat reference and the full language intersection of the pinned models. This supersedes the earlier Hindi-first/Tamil-optional scope. The runnable app retains BaatCheet branding and its existing real authentication, private recordings, review, sharing, replies, Family Thread and deletion.

## Implemented

- Desktop: navigation rail, searchable family list, centre conversation and right-hand Family Thread; a separate thread pane on medium widths.
- Mobile: one screen at a time, back navigation, fixed conversation header/composer. The Mobile/Desktop presentation control is hidden at phone widths; desktop can preview a centred phone frame without replacing its data.
- Sent/received bubbles include language/revision/status metadata and original/AI audio controls. Unsaved edits and captures are protected when changing context.
- All eleven languages are accepted by family and recording schemas and selectable in the sender: English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu.
- Outgoing target language comes from the selected contact. Explicit source language becomes the back-translation and reply-display language. Auto-detected/code-mixed recordings use English for sender review. A shared card freezes its message's pair, even if the contact is subsequently edited.
- The worker passes the chosen STT language, translation directions, topic display language and TTS language through the provider adapter. Same-language translation is an intentional identity operation.
- Incoming replies include an AI spoken translation in the sender's language, alongside the original recording, translated text and back-translation. Incoming audio is labelled AI-generated and cannot be shared as an approved outgoing message.
- Grounded date-expression extraction accepts exact original-script substrings only. It does not invent or resolve dates. Known conservative English/Hindi calendar suggestions are retained; native expressions can be manually confirmed or left undated. Outgoing approval still requires every date decision and a fresh meaning acknowledgement after editing.
- `/card` uses localized labels, consent, recovery text and fixed spoken instructions in all eleven languages. These files are generated in advance; opening a card makes no per-visit instruction-generation call.
- The implemented [UI/UX README](UI-UX-README.md) describes every screen and state.

## Colour reference

The owner explicitly asked for the official chat app's familiar colours. The sender uses neutral charcoal surfaces sampled directly from their supplied screenshot (`#161717`, `#1D 1F 1F`, control surface `#343636`), green `#25D 366` actions and the familiar dark green sent-bubble treatment. These neutral samples are from the user's screenshot, not a claim that every runtime theme uses one immutable official palette. The recipient retains the accessible light green/white card surface. Source reference: [Meta's official brand resource page](https://www.meta.com/en-gb/brand/resources/whatsapp/whatsapp-brand/). BaatCheet retains its own name and assets.

## Models and voices

The existing pinned providers remain `saaras:v 4`, `mayura:v 1`, `bulbul:v 4-flash` and `sarvam-105b-conversations`. Sarvam documents 23 STT languages and an eleven-language intersection for translation, TTS and the selected chat model.

The shared language catalog is [config/languages.json](../config/languages.json); voices are configured in [config/sarvam-models.json](../config/sarvam-models.json). Native persona IDs available in the installed SDK are used for Bengali, Gujarati, Kannada, Marathi, Punjabi, Tamil and Telugu. Malayalam and Odia currently use `simran_hi_conversation` as an explicitly configured shared multilingual v 4 voice. Sarvam documents that the persona's language tag does not restrict its supported output languages. Both languages passed actual synthesis/decoding checks. Selecting and evaluating native Malayalam/Odia personas remains a voice-quality improvement; no unverified persona or SDK version is silently substituted.

Sources: [model coverage](https://docs.sarvam.ai/api/getting-started/models), [TTS language codes and cross-language personas](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/how-to/set-the-language), [voice catalog](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices).

## Fixed recipient localization

`config/recipient-en.json` is the fixed source copy. `scripts/build-recipient-locales.py` generates complete locale JSON and seven spoken instructions per additional language, validates all keys and the sender-name placeholder, and records audio hashes/durations. Generated translations and new spoken instructions are marked `native_review_pending`. Existing owner-approved Hindi audio is preserved. Initial generated Hindi/Marathi locale outputs failed key validation; these were corrected/regenerated rather than shipping incomplete controls.

The app imports all locales at build time. Localized transport errors come from the chosen locale, rather than showing raw provider bodies. A non-sensitive locale preference is retained in session storage for unavailable/revoked-link feedback. The capability itself retains the existing restricted session handling.

## Verification

- TypeScript check passed after integration.
- Production build passed with the shared repository-level language catalog; Turbopack's root is explicitly the repository.
- **64 unit checks passed**, including the eleven-language schemas, frozen reply pairs, complete recipient controls/real WAV assets, unsupported-language rejection and exact-date grounding checks. Explicit fake provider responses in the date unit test are isolated contract tests, not live-service evidence.
- **11/11 real provider matrix cases passed**: English-to-selected-language translation/back-translation, native synthetic TTS and decoded audio, native STT, reply translation/back-translation and spoken audio, grounded date expressions and grounded topic quotes. One initial English assertion did not pass; its explicit rerun passed. This does not establish human translation accuracy. See [structured results](verification/multilingual-provider-results.json).
- **21 distinct browser checks verified across the main run and targeted rerun**: authentication (2), desktop/phone presentation (3), real multilingual family selection/search (1), landscape-phone behavior (1), same-origin proxy behavior (2), recipient locales (11), and a separate sharing-portal/offline-recovery contract check (1). The first main run reported 19 passed and one incorrect proxy-header assertion; the assertion was corrected to check the frontend HTML referrer policy rather than proxied upstream JSON, and both proxy checks then passed. The email-request test and recipient card-document tests use explicit contract stubs. Email delivery remains untested.
- **Eleven recipient-locale checks are included in that browser total**, not added again: each localized card rendered at phone width without horizontal overflow, loaded its real static listening WAV, hid the sender presentation control, and retained localized unavailable-link feedback after a simulated revocation response. These tests do not substitute for real API/worker or language-quality evidence.
- **11/11 full authenticated API/worker language round trips passed** across cooperating shards and a targeted English rerun. These use real hosted Supabase, leased workers and pinned Sarvam calls for English-to-selected-language outgoing cards and selected-language-to-English replies. See [sanitized application results](verification/multilingual-app-results.json). The first English case incorrectly required a nonempty topic list, although the contract permits no useful topic. Its audio/date/language stages succeeded; the test was corrected to allow an empty list while grounding every returned quote, and the English case passed on rerun. The earlier interrupted run is not counted.
- **The Linux Docker image build and local constrained-runtime smoke passed**: 512 MiB RAM and 0.1 CPU; public frontend, API health and all-three-process `/healthz` returned 200, and anonymous family access returned 401. Peak observed memory was 402.1 MiB, idle 273.4 MiB, with zero OOM or OOM-kill events. An initial readiness timeout at about 60 seconds was corrected with a 180-second startup grace and 15-second probes; it was not an OOM. See [runtime evidence](verification/docker-runtime-results.json). The image uses approximately 1.9 GB on disk; that is not RAM usage or a cloud sizing guarantee.
- **The complete real browser family-loop regression passed in 6.9 minutes**, bringing the distinct browser total to **22**. It exercised recording, editable review/re-approval, actual audio, presentation state, sharing, recipient permission recovery/reply, topic lifecycle and editing, call preparation, revocation and durable deletion. The initial sharing crash was fixed with an empty portal host separate from root-owned error feedback. Topic editing now applies the returned revision immediately; deterministic ordering and stable test identifiers prevent following a different row after refresh. See [actual full-loop result](verification/browser-family-loop-results.json).

Provider matrix command:

```powershell
.venv/Scripts/python.exe scripts/verify-multilingual.py
```

Full application language checks (configured development services and synthetic-account opt-in required):

```powershell
$env:BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS='1'
.venv/Scripts/python.exe -m pytest backend/tests/acceptance/test_multilingual.py -q
# Actual verification split this suite into three cooperating selections:
# -k "en-IN or hi-IN or bn-IN or gu-IN"
# -k "kn-IN or ml-IN or mr-IN or od-IN"
# -k "pa-IN or ta-IN or te-IN"
# After the contract assertion correction: -k "en-IN"
```

The multilingual suite uses cooperative leased queue processing and can run with the normal worker. The older `test_sender.py` and `test_cards.py` suites still claim the global queue strictly and require an isolated queue with the external worker stopped.

## Final local completion checks

All local implementation and deployment-package checks below are complete:

| Check | Status |
| --- | --- |
| Full authenticated API/worker language round trips | PASSED — 11 unique languages; initial English assertion correction and rerun preserved in the artifact |
| Extended real browser family-loop regression | PASSED — 6.9 minutes; real services and labelled synthetic accounts/audio |
| Docker image and constrained local runtime | PASSED — build and 512 MiB/0.1 CPU smoke; see runtime artifact |
| Final persistent local launcher restart and health checks | PASSED — website/API/IPv6, anonymous guards, heartbeat and all three service processes verified; see [local readiness](verification/local-final-preview.json) |

## Remaining release work

The app is now [publicly deployed over HTTPS](https://baatcheet-qeu0.onrender.com/) on Render Free; see [public verification](verification/public-deployment.md). Native-speaker review of newly generated text/instructions and message accuracy, physical phone testing and older-adult usability evaluation remain pending. The local launcher remains a separate PC-only development option. Historical Hindi-only verification documents retain their original scope and are not evidence of multilingual usability.
