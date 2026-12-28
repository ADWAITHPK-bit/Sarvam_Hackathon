# BaatCheet — Sharing, recipient replies and Family Thread

This guide records the original six-area Hindi family-loop milestone. The current sender has since gained a dark chat interface and eleven-language integration; see [current UI](UI-UX-README.md) and [multilingual work](multilingual-chat.md). The verification figures below belong to the original milestone.

## Implemented journey

1. The sender records, reviews, decides dates and approves Hindi audio as before.
2. **Share this voice note** lets them enter the name shown on the card and create a private seven-day link.
3. Copy, native sharing/fallback instructions, recipient preview, active-link status and revocation are available beneath the review.
4. A recipient opens `/card` without signing in. The Hindi page offers a large listening action, original/translated playback, reply consent, spoken recording guidance, recording/stop, listening back, send and record-again controls.
5. A submitted Hindi reply is linked on the server to the actual card, original message and family member. It is transcribed and translated into English, with a Hindi back-translation for review.
6. The sender refreshes saved notes or Family Thread, opens the reply and checks its original audio, transcript, translation and dates. Replies do not require outgoing Hindi TTS approval.
7. Family Thread shows grounded follow-up questions, immutable original quotes, AI-labeled English quote translations, date status and source audio. The sender can edit questions/titles, dismiss, mark followed up, keep open or reopen.
8. **Before calling** shows open topics and uncertain dates. An optional saved phone number enables a `tel:` link. It opens the device dialer; starting a call does not close topics.
9. **Delete message** requires confirmation. It immediately hides the message/replies and revokes cards, then a worker removes associated private audio and database content. Cleanup progress and failed-cleanup retry are available, including after reloading the family workspace.

At this original milestone the sender was a responsive workflow page and the recipient used Hindi. These layout/language limitations have since been superseded by the [chat redesign and multilingual integration](multilingual-chat.md). The lifecycle and security descriptions below still apply.

## Setup

Apply all migrations and run the API, worker and frontend using [sender setup](sender-setup.md). Migration `0003_cards_topics` adds cards, linked replies, topics, access policies and deletion receipts.

Set the backend `FRONTEND_ORIGIN` to the actual frontend origin. For the built preview used in verification:

```dotenv
FRONTEND_ORIGIN=http://127.0.0.1:3100
CORS_ORIGINS=http://127.0.0.1:3000,http://localhost:3000,http://127.0.0.1:3100
```

Use the public HTTPS origin after deployment. Keep service keys server-side. Fixed Hindi guidance already exists under `frontend/public/prompts/hi/`; the recipient now plays these assets rather than generating instruction audio per visit.

## Access and data lifecycle

- Only the current approved outbound revision, with completed translated audio, can be shared.
- A card expires seven days after creation. Only a hash of its random capability is stored; no raw token or share URL is persisted in a replay record.
- Repeating card creation with the same retry key/payload revokes that key's earlier card and returns a fresh capability. Changed payloads conflict. The UI retains the key across a failed creation attempt.
- The token travels in a URL fragment and the `X-Card-Token` request header, not a query parameter. The recipient stores it only in per-tab session storage.
- Full-link copy/handoff controls render before address-bar cleanup. If storage is blocked, the fragment stays in place and the page explains the limitation. Expiry, invalidity, revocation and explicit exit clear accessible saved capability state.
- The API checks card validity on every protected request. Card access is limited to its approved original/translated audio and its own reply-job status/retry; it cannot list a family or read another reply's audio/job.
- Edits revoke existing cards, clear generated audio approval and remove stale source topics. Quote grounding and revision checks also protect topic reads.
- Reply parent IDs are derived server-side. Database foreign keys and a trigger enforce the card/message/owner/family relationship.
- Topic dates remain pending or intentionally unresolved until the sender confirms them. Suggested date candidates never become confirmed due dates automatically.
- Deletion blocks access immediately and cancels active work. Private-asset removal is a durable job; a failed cleanup does not claim success. Content-free deletion receipts remain after source rows are removed.
- Deleted reply/upload retries retain a content-free tombstone until their retry record expires. Reusing that key cannot return a nonexistent job or silently recreate deleted audio. Deleting an individual reply leaves its parent card available for genuinely new replies.
- Generated assets register a storage intent before upload. A worker that notices deletion invalidated its lease removes a late upload instead of publishing it.
- These controls cover app-managed access/storage. They do not establish provider retention guarantees or make already-downloaded audio recallable.

## API additions

All sender requests require the existing authenticated session. Card requests use the card header. JSON inputs reject unknown fields.

| Endpoint | Behavior |
| --- | --- |
| `PUT /api/family/{id}` | Update family details, including optional phone |
| `POST /api/messages/{id}/cards` | Create/rotate an approved revision's private card; retry key required |
| `GET /api/messages/{id}/cards` | List link IDs, expiry and revocation metadata; never return old raw tokens |
| `DELETE /api/cards/{id}` | Revoke an owned card |
| `GET /api/card` | Read the valid recipient card |
| `POST /api/card/replies` | Validate/upload a consented recording; derive its parent; retry key required |
| `GET /api/media/{id}` | Sender or narrowly scoped card audio, including byte-range support |
| `GET /api/jobs/{id}` | Owner status, or the valid card's own reply-job status |
| `POST /api/jobs/{id}/retry` | Owner retry, or the valid card's own failed reply retry |
| `GET /api/family/{id}/topics` | Source-valid topics; `open`, `closed` or `all` |
| `PATCH /api/topics/{id}` | Revision-checked title/question editing |
| `POST /api/topics/{id}/close` | Revision-checked/idempotent followed-up or dismissed state |
| `POST /api/topics/{id}/reopen` | Revision-checked/idempotent reopening |
| `DELETE /api/messages/{id}` | Immediate access blocking plus queued physical cleanup |
| `GET /api/family/{id}/deletions` | Recoverable cleanup-job status/receipts |

The existing API returns the latest 20 messages and up to 100 topics. Older-history cursor pagination is not implemented in this increment.

## Verification

The test project and recordings are synthetic and explicitly labeled. Provider, auth, database and storage success below refers to actual configured services, not mock translations.

| Check | Result |
| --- | --- |
| Original sender + new card/thread acceptance checks | 3 passed in 315.29 seconds |
| Hosted card/thread lifecycle checks, including deleted-reply retry | 2 passed within the 39-check gate (265.44 seconds) |
| Latest unit suite, including database-independent anonymous access guards | 38 passed in 11.25 seconds |
| Production build, including dynamic `/card` | Passed |
| Full sender/recipient browser suite | 3 passed in 5.2 minutes |
| Recipient route HTTP headers | 200; no-store and no-referrer verified |

The backend verification covers approval-before-share, secret-free retry records, token rotation, expiry/revocation including media, foreign-owner denial, narrow card scope, malformed audio/metadata rejection, reply idempotency, real Hindi transcription/translation/topic extraction, immutable quotes, stale topic revisions, manual dates, source-edit invalidation, immediate deletion hiding, cleanup retry and actual storage removal.

A specifically named injected storage failure checks the cleanup error path; its successful retry uses actual storage. Browser permission/storage-denial checks use explicitly named error injections; normal recording/playback/reply checks use browser media APIs and the labeled Hindi/English audio fixtures. Automated auth uses real verified temporary sessions; it does not test delivery of email codes.

The final browser run covers fresh sign-in UI, mobile saved-note reload/reopening, original and approved playback, unsaved-work protection, offline recovery, card creation, token reload/storage fallback, Hindi listening, microphone-denial recovery, a real browser-recorded Hindi reply, translated reply review, source audio, topic close/reopen/edit, phone/dialer preparation, confirmed revocation followed by recipient unavailability, token clearing and completed message/audio deletion. Temporary account cleanup passed.

Verification found and corrected a topic-revision UI race after reopening: mutation responses now update local topic revisions immediately, and older refreshes cannot overwrite them. The browser test also scopes alerts to the card and waits for mutation confirmation before checking revocation. No actual phone call was placed. A final credential-free-CI regression check also verifies that anonymous calls are rejected before opening a database session.

## Screenshots

All populated screenshots use labeled synthetic data. Private link fields are not exposed in these images.

- [First screen after sign-in](verification/family-loop/sender-after-sign-in.png)
- [Saved notes on mobile](verification/family-loop/mobile-saved-notes.png)
- [Reopened mobile note](verification/family-loop/mobile-reopened-note.png)
- [Desktop review](verification/family-loop/desktop-reopened-note.png)
- [Hindi recipient — listen](verification/family-loop/recipient-ready.png)
- [Hindi recipient — review/send reply](verification/family-loop/recipient-reply-review.png)
- [Sender reply and Family Thread](verification/family-loop/sender-reply-and-thread.png)
- [Call preparation](verification/family-loop/call-preparation.png)
- [Revoked recipient card](verification/family-loop/recipient-revoked.png)

## Reproducing the checks

Run the backend gate with the external worker stopped because the test controls its own queue:

```powershell
# backend/
$env:BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS='1'
..\.venv\Scripts\python.exe -m pytest tests/unit tests/acceptance/test_cards.py -q -s
```

For the browser gate, run the API/worker and stable built frontend first:

```powershell
# frontend/
$env:BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS='1'
$env:BAATCHEET_WEB_URL='http://127.0.0.1:3100'
npm.cmd run test:e2e -- interface.spec.ts sender.spec.ts --workers=1
```

Do not rebuild the production output while testing that server. Browser traces are disabled for the authenticated flow so private capability/auth headers are not captured.

## Still outside this increment

This historical milestone left visual redesign and languages beyond Hindi for later. The [current chat redesign and eleven-language integration](multilingual-chat.md) now implements those areas. Public deployment, real email delivery verification, Android/iPhone and older-adult human usability checks, native-speaker review, the 20-case language-quality report and final demo/submission work remain pending. Automated synthetic examples do not certify translation accuracy or real-world accessibility.
