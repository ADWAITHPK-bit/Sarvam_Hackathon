> Historical project specification and implementation notes, archived on 28 December 2026. This document includes earlier milestones and proposed contracts. For current implemented behavior, deployment and test scope, use [README.md](README.md) and its verification links.

---

# 🪷 BaatCheet — A Voice Bridge for Families

> Speak naturally. Share across languages. Find a reason to call again.

BaatCheet helps family members stay connected across language and distance. A sender records a short voice note, reviews its translation, and shares a private voice card. The recipient can listen to both the original voice and the translated audio, then reply in their own language. The sender receives a translated reply and a Family Thread: open conversation topics with source-linked follow-up questions.

**Hackathon track:** Call Family More
**Status:** Dark chat-style sender redesign and eleven-language integration implemented locally. The sender has family chats, voice bubbles, three-panel review, a mobile/desktop presentation switch and a separate Family Thread. Recipient cards use the selected language for text and fixed spoken instructions. Provider and full authenticated API/worker checks passed across all eleven languages. The production build, 64 unit checks, 11 language API flows, 22 distinct browser checks and constrained Docker runtime verification passed locally. The app is publicly deployed on Render Free; public test results are recorded below. Native-speaker/usability evaluation remains pending.
**Live app:** [baatcheet-qeu0.onrender.com](https://baatcheet-qeu0.onrender.com/) — Render Free, deployed 28 December 2026. HTTPS supports phone microphone permission. Public verification and remaining limitations are recorded in [the deployment report](docs/verification/public-deployment.md).
**Demo video:** [Watch the 60-second demo](https://baatcheet-qeu0.onrender.com/demo) · [Download MP4](https://baatcheet-qeu0.onrender.com/demo/baatcheet-demo.mp4). Real app footage with sample data, original instrumental music and no narration.
**Repository:** [ADWAITHPK-bit/Sarvam_Hackathon](https://github.com/ADWAITHPK-bit/Sarvam_Hackathon).

## Sign in without repeated emails

Choose **Password** in the sign-in dialog. For local testing, see [the free password sign-in guide](docs/password-sign-in.md); generated test credentials stay in an ignored, owner-readable local file. Signed-in users can set a password for their own account from Password settings.

## Free full-app deployment

The website, API, worker and FFmpeg run in one Render Free Docker service at the live URL above. Follow [the free deployment guide](docs/deployment.md). Free idle sleep also pauses the worker. No paid compute, disk, database or credit purchase was added. Sarvam processing draws from the existing credits; hosting does not make AI usage unlimited.

## Current build evidence

**Current chat and multilingual increment:** see [implemented UI/UX](docs/UI-UX-README.md) and [language integration, verification and limitations](docs/multilingual-chat.md). Earlier milestones below retain their historical scope. Current verified results and unfinished checks are separated in [the verification record](docs/verification/chat-multilingual-results.md).

**Family loop — implementation:** private seven-day cards, no-login Hindi recipient recording/replies, source-grounded Family Thread, call preparation and durable message deletion are now implemented. Verification passed **38 unit checks**, **2 hosted lifecycle checks** and **3 browser checks**, including the full labeled synthetic family loop. See [implementation, setup and verification](docs/family-loop.md).

**26 December — mobile saved notes:** saved voice notes now remain accessible below the sender workflow on phones and desktop. Users can reopen a saved review and its available audio, see clear note statuses, refresh/retry the list, and keep unsaved work before switching notes. See [today's submission and verification](docs/submission-2026-12-26.md) and the [implemented UI/UX guide](docs/UI-UX-README.md). This increment builds on the previously submitted recording/review flow.

The recording/review milestone now includes the responsive Next.js page, email-OTP sign-in integration, family setup, browser recording/playback, editable transcript and Hindi translation, mandatory English back-translation review, recording-time correction, explicit date decisions and approved Hindi audio generation. The FastAPI routes, PostgreSQL migration, private Storage adapter and durable processing worker are implemented.

**Verification:** 33 local backend tests, TypeScript checking, the production frontend build and two real-browser interface/layout checks passed. The real hosted backend acceptance test and authenticated browser sender test also passed, using explicitly synthetic audio/accounts and live provider calls. Browser verification includes editing, a fresh back-translation, explicit date decisions and approved Hindi playback. Email delivery was not tested. See [sender setup](docs/sender-setup.md) and [phase-two results](docs/verification/phase 2-results.md).


- **17 local tests passed:** exact-quote grounding, unresolved dates, error redaction, real WebM/Opus, MP 4/AAC and Ogg/Opus conversion, overlong/oversized uploads and corrupt input.
- **25 real Sarvam API calls succeeded:** `saaras:v 4`, `mayura:v 1`, `bulbul:v 4-flash` and `sarvam-105b-conversations`. This verifies four product integrations at the provider level; it does not establish language accuracy or a completed user flow.
- **Three labelled synthetic speech samples** (English, Hindi and Hinglish) were transcribed, translated and back-translated. **Ten fixed Hindi prompt audio files** were generated and format-checked. The owner approved the current Hindi audio and translations; approval is bound to the generated artifact hashes.
- **The live gate reported 1 passed, 1 failed:** the provider pipeline passed; the human-approval test correctly failed because no fluent-reviewer approval has been recorded. The owner subsequently approved the current artifacts; the recorded-evidence gate now passes and phase 2 is unblocked.

See [actual provider evidence](docs/verification/phase 1-report.json), [current verification notes](docs/verification/phase 1-results.md), [Hindi prompt review](docs/verification/hindi-prompts.md) and [build/points checklist](docs/build-progress.md). All example speech is sample data; no real family recordings or API keys are committed.

## The problem

Families want to stay in touch, but different languages, busy schedules and remembering details from previous conversations can make starting a call difficult. Existing translation tools can help with language, yet a translated message alone can lose the familiarity of a loved one's real voice.

## The experience

1. **Record:** A sender selects a family member and records a short message in English, Hinglish or a supported language.
2. **Review:** BaatCheet transcribes and translates the message. The sender sees the original transcript, target-language translation and a back-translation into their own preferred language side by side. They can correct the source or translation; every edit requires fresh translation/back-translation as appropriate and a new review before sharing.
3. **Share:** The sender shares a link through the device's share menu or WhatsApp. The card identifies the sender and offers separate controls for the original recording and clearly labelled AI-generated translation.
4. **Reply:** The recipient opens the card, hears simple instructions in their chosen language, records a reply, listens back and sends it. No account or app installation is required for the recipient.
5. **Reconnect:** The sender listens to the original reply, reads its translation and sees open topics in the Family Thread. Each suggested question links to an exact quote in the transcript. A call button opens the phone dialer when a phone number is available; after the call, the sender can manually mark topics as followed up or keep them open.

Example: “Dadi mentioned her doctor’s visit. Ask how it went.” The source reply is available beside the suggestion so the sender can check the context.

## MVP scope

Build and test one complete two-way journey first. The original Hindi-first milestone is now extended to all eleven languages shared by the pinned models: English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. Every enabled language requires integration verification; native-speaker quality review remains a separate gate.

**Included**

- Sender profile and family member setup: name, relationship, preferred language, optional phone number and preferred form of address.
- Browser recording, playback and retry; a clear maximum duration, initially 30 seconds.
- Transcription, editable translation, mandatory back-translation into the sender’s preferred language and AI-generated translated audio.
- Original and translated audio on a mobile-friendly, shareable voice card, with one primary action visible at each step and spoken guidance after the recipient taps play.
- Recipient reply with recording preview and retry.
- A Family Thread with open topics, source-linked follow-up questions, and manual topic closure after a call.
- Call button and optional manual “Called” action.
- Expiring, revocable card links; message deletion; basic consent and privacy notices.
- A small developer-facing pipeline view showing actual processing stages and errors.

**Later:** languages beyond the current eleven-language intersection, scheduled reminders, family group summaries, phone-based access for non-smartphone users and consent-based voice cloning. These depend on research, implementation and testing; they are not MVP promises.

BaatCheet does not diagnose health conditions or determine how urgent a call is. A conversation starter is a suggestion, not a safety alert. Users decide when to call.

## Family Thread: the distinctive moment

The Family Thread turns individual voice notes into a small, useful list of things the family might want to talk about again. For example, if Dadi says “My scan is on Friday,” a thread can show **Scan on Friday · Open · Date unconfirmed** and suggest “How did your scan go?” with the exact source quote and a link to the original reply. When the sender taps **Call Dadi**, they see the open topics before the dialer opens. After the call, they can mark each topic **Followed up** or **Keep open**.

- Extract at most one or two candidate topics from a reply; the sender can edit, dismiss or reopen them. Do not automatically close a topic merely because a call was started or marked complete.
- Show when the source was recorded and whether the sender has manually marked the topic as followed up. “Open” means it has not been manually closed, not proof nobody discussed it.
- Require the model to return the exact source quote for each candidate. Normalize whitespace only, then check that the quote is a contiguous substring of the stored transcript; reject missing or mismatched quotes and show no suggestion for those candidates. Keep punctuation and wording intact. Link the verified quote to the original recording and transcript. Store `quote_translation` in the sender’s preferred language and show it directly under the original quote with the label **AI-generated translation**. Verify grounding against the original quote only; a translation is not substring evidence. Regenerate the quote translation when its source revision or display language changes; do not display a stale translation.
- Exact matching prevents invented quotes from being displayed, but does not prove the transcript or the suggested question is correct. The sender can inspect the original audio and edit or dismiss a suggestion. Do not infer a diagnosis, urgency or outcome.
- For the MVP, create topics from replies and let the sender close them manually. Automatic merging of similar topics or detecting that a call resolved one is future work.

## A nearly wordless recipient card

1. Show the sender's name and one large **Play** button, with an accessible label and a visual indicator.
2. After the recipient taps Play, play the fixed, pre-generated instruction audio in the recipient’s language, then play the original and clearly labelled translated message. Provide pause, replay and individual audio choices as secondary controls. The existing Hindi prompts have owner approval; the new locales still require native-speaker review.
3. When playback finishes, present one large **Reply** button and consent control. Play the fixed recording instruction audio in the recipient’s language; show a clear recording indicator and a stop control.
4. Play back the reply and offer large **Send** and **Record again** choices. Explain microphone permission when needed.

Spoken instructions are fixed assets under `frontend/public/prompts/<language>/`, not generated per request. The existing owner-approved Hindi prompt set is preserved. The ten additional language sets contain pre-generated listening, AI-translation disclosure, recording start/stop, review, send and microphone-permission guidance, with scripts, durations and hashes in their manifests. New translations and spoken instructions are marked `native_review_pending`; they are not described as fluent-speaker-approved. See [multilingual implementation and verification](docs/multilingual-chat.md). Outgoing message audio is generated from the approved message revision; incoming replies have separately labelled AI spoken translations.

Browsers can block audio autoplay, so the initial tap starts playback; do not depend on audio playing as soon as the page opens. Spoken prompts, screen-reader labels and readable text support different accessibility needs. Test the actual sequence with older adults on supported phones.

## Product principles

- **Real voice first:** preserve the sender's original voice alongside the translation. Never present synthetic speech as a person's real recording.
- **Meaning before style:** preserve names, relationships, dates, numbers, negations and uncertainty. Do not add promises, emotions or medical details. Keep names and preferred forms of address as supplied.
- **Human review:** the sender can correct transcripts and translations before sending. Treat uncertain speech as uncertain; allow a retry rather than silently guessing.
- **Accessible by design:** large labelled controls, high contrast, keyboard and screen-reader support, readable native script, and spoken guidance where feasible. Test with actual older adults and low-bandwidth devices.
- **Useful memory:** show the source, allow edits and deletion, and avoid unsupported mood or urgency labels.
- **Honest sharing:** a recipient can reply through a link, but the link is a bearer credential: anyone who has it may be able to use it until it expires or is revoked.

## Proposed architecture

```mermaid
flowchart LR
    S[Sender: record and review] --> API[FastAPI backend]
    API --> STT[Sarvam speech-to-text]
    STT --> TR[Sarvam translation]
    TR --> REVIEW[Sender reviews and edits]
    REVIEW --> TTS[Sarvam text-to-speech]
    TTS --> STORE[(Private database and media storage)]
    STORE --> CARD[Shareable recipient voice card]
    CARD --> REPLY[Recipient records reply]
    REPLY --> API
    API --> MEMORY[Source-linked conversation starter]
    MEMORY --> CALL[Sender reviews and chooses to call]
```

The sender's outbound sequence is **record → transcribe → translate → back-translate → review/edit → confirm dates → generate speech → share**. If the sender edits the translated text, generate speech from the final approved text so the audio and displayed text agree.

The inbound sequence is **reply → transcribe → translate → suggest a question → sender reviews source and decides whether to call**. The recipient can replay and retry before submission. If an AI step fails, show a recoverable error and preserve the recording until the user retries or discards it.

### Fixed infrastructure choices

| Layer | Fixed choice | Implementation |
| --- | --- | --- |
| Frontend | Next.js, TypeScript, Tailwind CSS | Render Docker web service |
| API | FastAPI, Python, httpx | Separate Render Docker web service with FFmpeg installed |
| Worker | Python worker | Render background worker; durable PostgreSQL jobs table, row locking and expiring leases |
| Authentication | Supabase Auth email OTP | Supabase SDK sign-in; API verifies the access token using the official SDK and checks ownership |
| Database | Supabase PostgreSQL | SQLAlchemy and Alembic; dedicated hosted development project, no SQLite alternative |
| Audio storage | Supabase Storage | Private `family-audio` bucket in the hosted development project |
| AI | Sarvam SaaS APIs | Real calls; exact model IDs and voice IDs must pass phase 1 and be pinned in `config/sarvam-models.json` |

Render hosts the frontend, API and worker; Supabase supplies auth, PostgreSQL and private audio storage. No alternative provider should be substituted silently. Follow the official [Supabase token verification](https://supabase.com/docs/reference/python/auth-getclaims), [private bucket](https://supabase.com/docs/guides/storage/buckets/fundamentals), [Render Docker](https://render.com/docs/docker) and [worker](https://render.com/docs/background-workers) documentation.

The database job table is the queue: workers claim rows transactionally with `FOR UPDATE SKIP LOCKED`, heartbeat every 10 seconds and use a 60-second lease. Expired leases become failed jobs with `WORKER_INTERRUPTED`; explicit retry creates a new job. Do not run durable work in a request-local background task. Poll job status every two seconds; no SSE in the MVP.

### Audio contract

The browser probes `MediaRecorder.isTypeSupported` and prefers `audio/webm;codecs=opus`, then `audio/mp 4`, then `audio/ogg;codecs=opus`. If none works, explain that recording is unsupported. The backend checks the actual container and stream with FFprobe, not just the supplied MIME type. Accept WebM/Opus, MP 4/AAC and Ogg/Opus; reject other combinations. Upload limit: 10 MiB; decoded duration: greater than zero and at most 30 seconds. Check duration before and after conversion, and never silently trim.

Normalize every accepted recording to **RIFF WAV, signed 16-bit little-endian PCM (`pcm_s 16le`), 16,000 Hz, mono** before speech-to-text. Invoke FFmpeg with an argument list, generated temporary paths, a 30-second conversion timeout and no shell interpolation:

```text
ffmpeg -nostdin -v error -i INPUT -vn -ac 1 -ar 16000 -c:a pcm_s 16le OUTPUT.wav
```

Preserve the original for playback, store the normalized WAV privately for processing, and clean temporary files in `finally`. Do not run `-t 30` to conceal overlong input. Treat the TTS response as a separate asset; verify its returned format before playback and do not assume it is the STT format.

Pin and verify specific Sarvam model identifiers, supported language pairs, voices, audio formats, limits and account access during implementation. Do not claim a language works until both directions and all relevant stages have been tested. Sarvam's [language support documentation](https://docs.sarvam.ai/api/getting-started/supported-languages) and [speech-to-text FAQ](https://docs.sarvam.ai/api/speech-to-text/faq) are the starting points. The documentation states that speech-to-text audio longer than 30 seconds requires the Batch API; enforce the chosen limit and handle edge cases.

The optional developer pipeline view should show real request status and timings; it must never imply that a cached or simulated result was generated live. Use the fixed job-status polling contract below.

## Privacy and access

- Authenticate the sender before exposing their family profiles, message history, recordings or deletion controls. Use Supabase Auth email OTP and verify every sender request; do not ship a publicly accessible dashboard.
- Generate a separate high-entropy random token for each shared card. Set an expiry, allow revocation, store a hash of the token server-side and validate it on every card and media request. Avoid including personal information in the URL.
- Keep recordings in private storage. Authorize playback through the sender's session or a valid card token, through an API streaming proxy that checks access on each request. Do not issue reusable storage URLs to recipients; revocation must block subsequent media requests too. Do not expose permanent public bucket URLs.
- Explain to both participants that audio and text are processed by AI providers, and obtain consent before recording or processing. Explain that anyone with the link can access the card until it expires or is revoked.
- Allow the sender to delete a message and its derived transcript, translation, audio and suggestions. Describe retention and deletion behavior clearly, including any provider retention outside the app's control. Provide a recipient contact/report path for deletion requests.
- Apply upload size and duration limits, file-type validation, rate limiting and server-side API key management. Avoid logging audio, transcripts, tokens or sensitive personal details.
- Review provider terms and configure actual retention periods before launch. These safeguards are implementation requirements, not guarantees of security.

## Dates and review rules

Every recording carries `recorded_at` as a UTC timestamp plus an IANA `recording_timezone` captured on the recording device. Store `received_at` independently; never substitute server arrival time for recording time. Missing or implausible recording metadata requires confirmation rather than a guessed date. The sender can correct the timezone/reference time with an audit entry.

Keep expressions such as “Friday”, “kal” and “15 March” verbatim. Compute candidates relative to the recording's local date and grammatical context, but preserve ambiguity: “kal” may mean yesterday or tomorrow; a date without a year also needs confirmation. Store candidate dates separately from `resolved_date`. `resolved_date` stays null until the authenticated sender explicitly confirms a date. They can also choose `unresolved`, leaving it null. No due-date sorting or dated reminder may use an unconfirmed candidate. Recipient replies follow the same rule, with confirmation by the dashboard owner.

The review displays the target text and its back-translation into the sender's preferred language. Back-translation is another model output, not a correctness guarantee. Approval requires acknowledgment of the current revision and all date expressions marked either confirmed or intentionally unresolved. Any source or translation edit invalidates earlier approval and regenerates the affected translation/back-translation. Outgoing audio is generated only from the approved target revision; sharing is blocked until that revision’s audio succeeds. Incoming replies have a clearly labelled AI spoken translation for the sender and cannot be shared as approved outgoing cards.

## Data model

All IDs are UUIDs; timestamps are UTC RFC 3339. Foreign keys and ownership checks enforce these relationships.

| Entity | Required fields and invariants |
| --- | --- |
| User | `id` = Supabase auth subject, `preferred_language` |
| Family member | `id`, `owner_id`, `name`, `relationship`, `native_language`, `form_of_address`, nullable `phone_number` |
| Message | `id`, `family_member_id`, `direction` (`outbound`/`inbound`), nullable `reply_to_card_id`, nullable `reply_to_message_id`, `recorded_at`, `recording_timezone`, `received_at`, private asset IDs, transcript, target text, back-translation, revision, review state |
| Voice card | `id`, `message_id`, `message_revision`, token hash, `expires_at`, `revoked_at`; only an approved outbound message may be shared |
| Date expression | `id`, `message_id`, `revision`, source quote, `candidate_dates`, nullable `resolved_date`, status (`pending`/`confirmed`/`unresolved`), confirmation actor/time |
| Family topic | `id`, `family_member_id`, `source_message_id`, `source_revision`, `source_quote` (immutable verified original), `quote_translation` (AI-generated in the sender’s preferred language), `quote_translation_language`, editable title/question, `date_expression_id`, `status` (`open`/`closed`), revision, timestamps |
| Job | `id`, `message_id`, kind, state, stage, attempt, error, lease and heartbeat timestamps |

Every inbound message must reference both the card used and the outbound message it answers. Derive these on the server from the validated card, never from client-supplied IDs. Enforce that the card's message equals `reply_to_message_id` and that both messages belong to the same family member. Outbound messages have null reply references. Revocation prevents new replies but does not delete historical relationships. Deleting a message cascades to cards, replies, dates and topics; remove associated private assets through a durable cleanup job. If a source transcript is revised, revalidate quotes and hide invalidated topics pending extraction; never retain stale quotes as verified.

## API contract

This section records the broader target contract. Sender, card, reply and topic routes are implemented; [the family-loop guide](docs/family-loop.md) states the current boundaries, including pagination and verification filenames. Examples are **labelled contract fixtures**, not successful requests or real family data. Short IDs such as `m 1` stand for UUIDs in examples only. JSON bodies reject unknown fields. Lists return `items` and `next_cursor`; default `limit=20`, maximum 100. Dates use ISO 8601; revision numbers start at 1. Responses use `application/json` except audio streaming and 204 responses.

Sender calls require `Authorization: Bearer <Supabase access token>`. Card calls require `X-Card-Token`. On an incoming share link, read the token from the URL fragment and keep it in `sessionStorage` (key `baatcheet.cardToken`) so reload in the same tab works. A new fragment token replaces the saved token; a tokenless reload restores the saved token. Before removing the fragment from the address bar, render **Open in browser / Copy link** controls using the full share link, including its token. Once those controls are available and session storage succeeds, use `history.replaceState` to remove the fragment without navigation. Keep the controls available by reconstructing the full link from the saved token; never copy the tokenless address-bar URL. Open in browser uses that full link for the platform handoff; Copy link provides a fallback where an embedded browser cannot hand off automatically. If storage fails, retain the fragment and explain that reload persistence is unavailable. Clear the saved token and hide or disable these controls on expiry, revocation or explicit exit. Never put the token in localStorage, analytics, server-rendered pages or logs. Session storage supports reload in the same tab; another browser needs the full link. Apply `Cache-Control: no-store` and a no-referrer policy to cards. Never log token headers. Non-owned sender resources return 404.

### Family setup and messages

`POST /api/family` → 201:

```json
{"name":"Dadi","relationship":"grandmother","native_language":"hi-IN","form_of_address":"Dadi","phone_number":null}
```

```json
{"id":"f 1","name":"Dadi","relationship":"grandmother","native_language":"hi-IN","form_of_address":"Dadi","phone_number":null}
```

`POST /api/messages` is multipart/form-data, not a JSON audio body: `audio` is the binary file and `metadata` is a JSON string:

```json
{"family_member_id":"f 1","source_language":"auto","recorded_at":"2026-12-24T 10:00:00Z","recording_timezone":"Asia/Kolkata","consent":true}
```

Returns 202:

```json
{"message_id":"m 1","job_id":"j 1","state":"queued"}
```

`GET /api/messages/{id}` returns 200 with the current review document. Before transcription, text fields are null, dates are empty and `review_state` is `processing`. Example after processing:

```json
{"id":"m 1","family_member_id":"f 1","direction":"outbound","reply_to_card_id":null,"reply_to_message_id":null,"recorded_at":"2026-12-24T 10:00:00Z","recording_timezone":"Asia/Kolkata","revision":1,"review_state":"needs_review","transcript":"I will call Friday.","source_language":"en-IN","target_language":"hi-IN","target_text":"मैं शुक्रवार को फ़ोन करूँगा।","back_translation":"I will call on Friday.","back_translation_language":"en-IN","dates":[{"id":"d 1","source_quote":"Friday","candidate_dates":["2026-12-25"],"resolved_date":null,"status":"pending"}],"original_asset_id":"a 1","translated_asset_id":null}
```

`GET /api/family/{id}/messages?limit=20&cursor=...` → 200 `{"items":[],"next_cursor":null}`; items have the message shape above.

`PATCH /api/messages/{id}` → 202; edits start a fresh review job:

```json
{"revision":1,"transcript":"I will call Friday evening."}
```

```json
{"message_id":"m 1","revision":2,"job_id":"j 2","state":"queued"}
```

Allow exactly one of `transcript`, `target_text`, or a pair of `recorded_at` and `recording_timezone` per edit, plus the required current `revision`. Source edits regenerate target text and back-translation; target edits regenerate back-translation; metadata edits regenerate date candidates and review. An inbound source edit regenerates its translation and topics. Conflicting revisions return 409. Reject edits while a processing job is active. Editing a shared message revokes all existing cards for it and invalidates its generated audio; it must be reviewed and shared again. Jobs check the current revision before committing output. Incoming original transcripts remain recoverable in the audit history and are deleted with the message.

`PUT /api/messages/{id}/dates/{date_id}` → 200:

```json
{"revision":1,"status":"confirmed","resolved_date":"2026-12-25"}
```

```json
{"id":"d 1","message_id":"m 1","revision":1,"source_quote":"Friday","candidate_dates":["2026-12-25"],"status":"confirmed","resolved_date":"2026-12-25"}
```

Alternatively send `{"revision":1,"status":"unresolved","resolved_date":null}`. A confirmed date must be a valid date but may differ from candidates; record the sender's selection and time. Updating a date decision does not change the text revision. Pending date decisions block outbound approval; an inbound topic may remain undated while its date is pending.

`POST /api/messages/{id}/approve` → 202 for outbound messages:

```json
{"revision":1,"back_translation_reviewed":true}
```

```json
{"message_id":"m 1","revision":1,"job_id":"j 3","state":"queued"}
```

Reject missing/stale back-translations or pending date decisions. TTS failure leaves the message unshareable. Inbound replies need no TTS approval; they are translated for the sender's review.

### Cards, replies and media

`POST /api/messages/{id}/cards` with `{"revision":1}` → 201:

```json
{"id":"c 1","message_id":"m 1","expires_at":"2026-12-31T 10:00:00Z","share_url":"https://example.invalid/card#TOKEN"}
```

Expiry is seven days after creation. Replace the example host with the configured frontend origin. Return the raw token only inside the immediate creation response's `share_url`; persist its hash on the card. Card creation is the exception to ordinary response replay: repeating the same `Idempotency-Key` and identical payload atomically revokes the earlier card for that key and issues a new card with a new token, returning 201 with the same response shape and a fresh `id`, expiry and `share_url`. A changed payload still returns `IDEMPOTENCY_CONFLICT`. Serialize concurrent requests for the same actor/key so only the latest issued card remains active; the client serializes creation retries and uses the latest response. If a response is lost, another retry rotates the card again; never attempt to recover a previous raw token. The replay record may reference the latest card ID, actor, route, request fingerprint and timestamps, but must never contain `share_url`, raw tokens or a response body containing either. This also applies to logs, traces and error reports. `GET /api/card` with `X-Card-Token` → 200:

```json
{"card_id":"c 1","message_id":"m 1","sender_name":"Sample sender","language":"hi-IN","original_asset_id":"a 1","translated_asset_id":"a 2","translated_text":"मैं शुक्रवार को फ़ोन करूँगा।","expires_at":"2026-12-31T 10:00:00Z"}
```

`POST /api/card/replies` uses the same multipart fields as upload, but metadata contains only:

```json
{"recorded_at":"2026-12-24T 11:00:00Z","recording_timezone":"Asia/Kolkata","consent":true}
```

Returns 202:

```json
{"message_id":"m 2","reply_to_card_id":"c 1","reply_to_message_id":"m 1","job_id":"j 4","state":"queued"}
```

Limit card access to its displayed outbound assets and submission/job status of its replies; never return the owner's timeline or topics. `GET /api/media/{asset_id}` streams the stored audio with its actual content type and range support. Accept either sender auth or a card token, validate access on every request and disallow unrelated assets. `DELETE /api/cards/{id}` revokes immediately and returns 204. `DELETE /api/messages/{id}` returns 202 `{"job_id":"j 5","state":"queued"}`; hide the data immediately, then delete storage assets through the cleanup job. Report cleanup failure through that job rather than claiming deletion completed.

### Family topics

`GET /api/family/{id}/topics?status=open&limit=20&cursor=...` → 200; `status` accepts `open`, `closed`, or `all`:

```json
{"items":[{"id":"t 1","family_member_id":"f 1","source_message_id":"m 2","source_revision":1,"source_quote":"मेरा स्कैन शुक्रवार को है।","quote_translation":"My scan is on Friday.","quote_translation_language":"en-IN","title":"Scan","question":"How did the scan go?","date_expression_id":"d 2","resolved_date":null,"date_status":"pending","status":"open","revision":1}],"next_cursor":null}
```

`PATCH /api/topics/{id}` edits only the title and/or question:

```json
{"revision":1,"title":"Ask about the scan","question":"How did your appointment go?"}
```

Return 200 with the full topic object above and `revision` incremented. Source IDs and quotes are immutable. `quote_translation` and `quote_translation_language` are server-generated read-only fields returned on every topic; display the translation below the original quote with **AI-generated translation**. Topic edits cannot overwrite them. `POST /api/topics/{id}/close` and `POST /api/topics/{id}/reopen` each accept `{"revision":2}` and return the full updated topic with incremented revision and the requested status. Repeat calls at the current revision leave an already matching state unchanged. Stale revisions return 409. Topics are generated from verified replies; no `/api/suggestions` resource exists.

### Jobs, retries and errors

`GET /api/jobs/{id}` → 200:

```json
{"id":"j 1","message_id":"m 1","kind":"outbound_review","state":"running","stage":"back_translate","attempt":1,"error":null}
```

Kinds: `outbound_review`, `outbound_audio`, `inbound_reply`, `delete_message`. States: `queued → running → succeeded` or `queued/running → failed`. Terminal jobs never return to running. Stages: `queued`, `normalize`, `transcribe`, `translate`, `back_translate`, `extract_dates`, `extract_topics`, `verify_quotes`, `synthesize`, `delete_assets`, `complete`. Only relevant stages run for each kind. A succeeded job reports `stage:complete`; a failed job retains the failing stage. `attempt` starts at 1 and increments across explicit retries. Extraction failures are visible failed inbound jobs even if translation already succeeded; retry resumes extraction without retranscribing. Message review states: `processing`, `needs_review`, `generating_audio`, `ready`, `failed`, `deleting`. Outbound review success gives `needs_review`; approved audio success gives `ready`; inbound translation success gives `needs_review`. Errors set `failed` and retain recoverable inputs. Deletion success removes the message but retains a non-content job receipt.

A card can poll only jobs created through that card's reply endpoint and receives the job shape with no transcript. `POST /api/jobs/{id}/retry` accepts `{}` and returns 202 `{"job_id":"j 6","retry_of":"j 1","state":"queued"}`. Sender owners may retry failed jobs; cards may retry only their own failed reply jobs while valid. Retry reuses completed stages of the same message revision; changed input requires a new review. Enforce one active job per message/kind/revision and idempotent stage writes. All mutation POSTs require a UUID `Idempotency-Key`: identical requests replay their response except card creation, which revokes and reissues as specified above; a reused key with a changed payload returns 409. Persist replay records for 24 hours, scoped to actor and route. Never store raw tokens or `share_url` in replay records; persist only non-secret replay metadata for card creation. Authenticate and validate current access before any replay or rotation, including card expiry/revocation checks. Rotation behavior applies while the key record is retained; a key reused after retention is treated as a new request.

Every error uses this envelope, including FastAPI validation errors:

```json
{"error":{"code":"REVISION_CONFLICT","message":"Refresh the message before editing.","retryable":false,"request_id":"req-123","details":{"current_revision":2}}}
```

A failed job uses the same error object in its `error` field. Never return provider secrets or raw internal exceptions.

| HTTP | Error codes |
| --- | --- |
| 400 | `INVALID_REQUEST`, `INVALID_AUDIO`, `RECORDING_METADATA_INVALID` |
| 401 | `AUTH_REQUIRED`, `AUTH_INVALID`, `CARD_INVALID` |
| 403 | `CONSENT_REQUIRED` |
| 404 | `NOT_FOUND` |
| 409 | `REVISION_CONFLICT`, `INVALID_STATE`, `IDEMPOTENCY_CONFLICT`, `REVIEW_REQUIRED`, `DATE_CONFIRMATION_REQUIRED` |
| 410 | `CARD_EXPIRED`, `CARD_REVOKED` |
| 413 | `UPLOAD_TOO_LARGE`, `AUDIO_TOO_LONG` |
| 415 | `UNSUPPORTED_AUDIO` |
| 422 | `VALIDATION_ERROR`, `LANGUAGE_UNSUPPORTED` |
| 429 | `RATE_LIMITED` (include `Retry-After`) |
| 502 | `PROVIDER_FAILED`, `PROVIDER_OUTPUT_INVALID`, `STORAGE_FAILED` |
| 503 | `PROVIDER_UNAVAILABLE`, `WORKER_INTERRUPTED`, `SERVICE_NOT_CONFIGURED`, `SERVICE_UNAVAILABLE` |
| 504 | `CONVERSION_TIMEOUT`, `PROVIDER_TIMEOUT` |

Only transient provider, storage, rate-limit, interrupted-worker and timeout errors have `retryable:true`; edits or reauthentication resolve other errors. Invalid extracted quotes are dropped and counted in the job report; do not turn them into invented suggestions. Invalid structured provider output fails the extraction stage visibly, with the original reply still accessible.

## Original phase gates and current verification

The original phase 1 was a **Hindi-only hard gate** (already passed for its approved artifacts). Verify English/Hinglish capture, both Hindi translation directions, pinned model IDs, selected voices, back-translation, quote translation and structured topic extraction using real APIs. Also generate, play and obtain fluent-speaker sign-off for every fixed Hindi instruction prompt. If a required Hindi language/model or prompt fails, lacks credentials or lacks a reviewer, **stop implementation after documenting the blocker**: stage, model/language or prompt asset, request ID if applicable, sanitized error and reproducible command. Report to the user; never substitute simulated output. A failed Hindi automated check or missing Hindi reviewer sign-off keeps this gate closed.

The owner has since expanded the implementation scope to all eleven shared model languages. The earlier Tamil-only optional rollout is superseded. Track integration evidence for every enabled language, and track fluent-speaker review separately without treating machine-generated localization as human approval. See `docs/multilingual-chat.md` for current evidence and release limitations.

Never use silent mocks, invented evaluation outcomes or fake live demo data. Unit tests and explicitly labelled browser contract stubs can exercise isolated controls or error states, but they do not satisfy real integration gates. Any seeded message data must have `is_seed:true` in its fixture metadata and a visible **Sample data** label in the UI and video. Real integration tests fail rather than skip when credentials or required fixtures are missing. The eleven-language provider and API/worker suites are separate from native-speaker review. Never print secrets or private capability links in reports.

The table below preserves the original five-phase plan. Current multilingual commands and evidence are recorded in [the multilingual guide](docs/multilingual-chat.md); historical plan filenames are not a claim that every listed test exists. Phase-one and phase-two test commands are implemented. The authenticated phase-two tests require real Supabase configuration; missing prerequisites fail explicitly. Card/thread lifecycle checks are implemented in `tests/acceptance/test_cards.py`, and the browser family loop is covered by the expanded `sender.spec.ts`. The older phase-three/four filenames below remain target interfaces; use the actual commands in `docs/family-loop.md`. Phase-five deployed/evaluation checks remain future work. `pytest` runs from `backend/`; `npm` commands run from `frontend/`. Tests must exit nonzero on failure and save actual evidence in `docs/verification/`. Human checks are additional gates, never replaced by invented assertions.

| Phase | Deliverable | Required runnable acceptance checks |
| --- | --- | --- |
| 1 | Pinned provider configuration and real audio pipeline | `python -m pytest tests/integration/test_sarvam_gate.py -m live --strict-markers` — real English/Hinglish STT, both Hindi translation directions, back-translation, quote translation, TTS and grounded JSON extraction; FFprobe verifies outputs. Include fixed Hindi prompt asset/manifest/playback tests and Hindi fluent-reviewer sign-off. Stop on any required Hindi failure. |
| 2 | Sender auth, upload, dates and reviewed back-translation | `python -m pytest tests/acceptance/test_sender.py` — real local Supabase auth/database/storage, ownership denial, edit invalidation, ambiguous dates, approval and idempotency. `npm run test:e 2e -- sender.spec.ts` exercises the review UI against a real configured pipeline. |
| 3 | Voice-led cards and correctly linked replies | `python -m pytest tests/acceptance/test_cards.py` — expiry/revocation including media, secret-free card replay records and revoke/reissue retries, reply foreign keys, MIME/duration rejection and range playback. `npm run test:e 2e -- recipient.spec.ts` tests play/record/retry/send, denied mic and network errors, sessionStorage reload recovery, full-link controls before address-bar cleanup, copy/handoff and storage-failure fallback. |
| 4 | Verified Family Thread and lifecycle API | `python -m pytest tests/acceptance/test_topics.py` — substring rejection, original quote plus read-only quote translation and its AI label, revision invalidation, confirmed-only dates, list/edit/close/reopen, source deletion and ownership. `npm run test:e 2e -- thread.spec.ts` verifies source access and manual closure. |
| 5 | Deployed flow, evaluation and recovery | `python -m pytest tests/integration/test_deployed_flow.py -m live --strict-markers` and `npm run test:e 2e -- deployed.spec.ts` — real two-way flow, retries, worker interruption and asset cleanup against a dedicated test account. Publish the 20-case report and complete the human accessibility/usability checks. |

Use local Supabase for repeatable service tests; deployed checks use an isolated account and test namespace. Browser recording fixtures and synthetic test identities must be labelled. Chromium and WebKit automation complement manual Android Chrome and iPhone Safari checks; they do not certify those devices. Keep the five-day schedule as a target, not permission to bypass a gate.

## Code-mixing acceptance case

Use a consented or clearly labelled sample that mixes languages, a name, a date, a number and a negation. Example input: “Amma, Ravi ka appointment 15 March ko hai, lekin woh kal nahi jaa raha.” Have a fluent speaker verify the intended meaning before recording. Show the original recording, transcript and final translation side by side; visibly check **Ravi**, **15 March**, the ambiguous **kal** and the negation, then show explicit date confirmation against the recording timestamp. Never claim the pipeline passed until the actual output is reviewed, and do not quietly correct a failure in the demo without showing that it was edited.

## Validation

### Publish a small evidence report

Before submission, prepare approximately 20 consented or synthetic test utterances across the language directions actually demonstrated. Include multiple cases involving names, dates and numbers, negation, code-mixing, unclear audio and honorifics. A fluent speaker should define the expected meaning and independently review the transcript and translation; record whether sender edits were required. This is a small qualitative evaluation, not a representative accuracy benchmark.

Save the results in `docs/evaluation.md` once tested, with columns for case ID, language direction, challenge, expected meaning, observed transcript/translation, pass or fail, corrections, and notes. Report the number passed and failed for each category, including failures and any cases not tested. Use synthetic examples or permissioned, anonymized material; do not publish private family recordings or identifying details without consent. Do not populate the report with invented outcomes.


- **Language quality:** Ask fluent speakers to check a small set of real, consented examples for meaning, names, numbers, negation and respectful address. Include code-mixing and unclear audio. Record errors rather than claiming blanket accuracy.
- **Usability:** Ask at least one older adult to open a card, play both versions, record, replay and submit without coaching; note where they need help. Obtain consent and avoid using sensitive material in a public demo.
- **Reliability:** Test permission denial, unsupported recording formats, network loss, failed AI requests, duplicate submissions and recording duration limits. Confirm users can recover or retry.
- **Access and deletion:** Verify that expired and revoked tokens fail, one user cannot access another's messages, and deletion removes associated app-controlled data. Verify media URLs do not remain publicly accessible.
- **Accessibility:** Check touch targets, contrast, screen-reader labels and keyboard navigation; test the supported mobile browsers and low-bandwidth conditions.
- **Success measure:** Observe whether the recipient can independently send a reply and whether the sender chooses to place or record a follow-up call. With a small demo sample, report observations rather than broad impact claims.

## Human tasks

### Demo story

Open with one specific, consented moment: “Last week Dadi told me about her scan. I meant to ask how it went, but I forgot.” If this is fictional or reconstructed, say so. Show her earlier reply and the open **Scan on Friday** thread with its exact source quote.

Then demonstrate a single loop: the grandchild records a messy Hinglish update with a name, date and negation; reviews the transcription and Hindi translation; and shares the card. Dadi taps Play, hears the original voice and translated audio, then records and sends a reply. The grandchild checks the new source-linked topic, taps **Call Dadi**, and manually marks the scan topic followed up after the call. Close by showing a concise summary of the actual evaluation results and one genuine limitation. The developer view can show real pipeline stages if time permits.

Use consenting participants or clearly identified sample recordings. Do not expose a real private card link in the public demo.

### Sarvam integration and submission checklist

Implemented provider integrations: **Saaras v 4** for speech-to-text, **Mayura v 1** for translation, **Bulbul v 4 Flash** for text-to-speech and **Sarvam 105B Conversations** for source-grounded candidate topics and follow-up questions. Exact model and voice IDs are pinned in `config/sarvam-models.json`. The current integration covers the eleven-language intersection, with human quality review tracked separately. Model or voice substitutions require fresh integration verification. Prism is outside this implementation.

- [ ] Verify the current hackathon rules, dates, scoring criteria and submission requirements from the organizer; the checklist below is a plan, not a claim about official points.
- [ ] Make meaningful commits on each of the five planned build days if required or useful, without fabricating activity.
- [ ] Publish genuine progress posts; the current rules award 4 points per approved post, up to five per day (reset at midnight IST). Include only approved demo material.
- [ ] Complete the organizer's product feedback form if required or available.
- [ ] Fill in the actual demo URL, video URL, team members and project status before submission; remove placeholders only when real details exist.
- [ ] Include the measured results and limitations in `docs/evaluation.md`, and verify every claimed integration actually works.
- [ ] Check the deployed demo, share-link expiry, privacy notices and submission links before submitting.

## Local development

**Windows local preview:** double-click [Start-BaatCheet.cmd](Start-BaatCheet.cmd), then open **http://localhost:3000**. The starter runs the frontend, API and worker independently of temporary chat terminals, supports IPv 4/IPv 6 localhost, and reuses an already-running instance. Use [Stop-BaatCheet.cmd](Stop-BaatCheet.cmd) to stop it. See [local preview instructions](docs/local-preview.md) and [verified startup results](docs/verification/local-launcher-results.md).

Implemented now: the responsive chat-style Next.js sender and eleven-language recipient interfaces, private cards and replies, Family Thread, call preparation, durable deletion, authenticated FastAPI routes, PostgreSQL migrations, private Storage integration, worker, provider adapters, fixed multilingual spoken instructions and verification tests. Follow [the sender setup guide](docs/sender-setup.md) to connect hosted Supabase and start the app. A new installation needs its own connection settings; the recorded sender and family-loop gates passed against the configured hosted test project.

Prerequisites: Python 3.11+, FFmpeg and FFprobe on PATH, and a Sarvam API key. On Windows the CLI also discovers the ignored `.tools/ffmpeg/*/bin/` build used locally; otherwise set `FFMPEG_PATH` and `FFPROBE_PATH` in `.env`. Install the tools from the [FFmpeg download page](https://ffmpeg.org/download.html). Node.js and Docker/local Supabase are needed for later phases.

Run from the repository root in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e './backend[test]'
# Only if .env does not exist yet; preserve any existing key.
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Add SARVAM_API_KEY to .env locally. Never commit it.
Set-Location backend
..\.venv\Scripts\python.exe -X utf 8 -m pytest tests/unit -q
```

Fresh real provider verification spends Sarvam credits and generates new samples, invalidating earlier human review:

```powershell
..\.venv\Scripts\python.exe -X utf 8 -m pytest tests/integration/test_sarvam_gate.py -m live --strict-markers -q
```

Until human approval is recorded, this command intentionally exits nonzero on the human-review gate. Open `.local/phase 1/review.html` from the repository root to listen to the generated assets and compare source, transcript, translation and back-translation. The files are local sample data, not a deployed demo.

After a fluent reviewer explicitly approves the exact generated artifacts, record their real details in `docs/verification/hindi-review.json` without modifying the artifact hashes. Validate without spending credits:

```powershell
..\.venv\Scripts\python.exe -X utf 8 -m app.verify --check-review
..\.venv\Scripts\python.exe -X utf 8 -m pytest tests/integration/test_sarvam_gate.py -m live --strict-markers --use-recorded-evidence -s
```

The latter explicitly checks recorded real-run evidence and human approval; it does not make fresh API calls. To rerun the providers, omit `--use-recorded-evidence` and review the newly generated output again. No reviewer approval is inferred from a technical test result.

## Project structure

```text
Sarvam_Hackathon/
├── README.md
├── .env.example
├── .github/workflows/backend-tests.yml
├── config/sarvam-models.json          # Explicit model/voice candidates; gate status in evidence
├── backend/
│   ├── pyproject.toml
│   ├── app/                          # Provider, audio, grounding and verification modules
│   └── tests/                        # Unit tests and explicit live Hindi gate
├── frontend/                         # Next.js app, browser tests and fixed Hindi prompts
├── docs/verification/                # Actual results and recorded human approval
└── .local/phase 1/                     # Ignored synthetic sample audio and local review page
```

## Team

_Add team members and roles._
