# BaatCheet — A Voice Bridge for Families

> Speak naturally. Share across languages. Find a reason to call again.

BaatCheet helps family members exchange voice notes across languages. Record a short update, check its translation and back-translation, approve the audio, and share a private link. Your family can listen and reply without creating an account. A source-linked **Family Thread** helps you remember what to ask about when you call.

**Sarvam Year-End Hackathon · Track: Call Family More · Team: NullPointer**

| Try BaatCheet | Link |
| --- | --- |
| Live app | https://baatcheet-qeu0.onrender.com/ |
| One-minute product demo | https://baatcheet-qeu0.onrender.com/demo |
| Download demo MP4 | https://baatcheet-qeu0.onrender.com/demo/baatcheet-demo.mp4 |
| Public verification report | [Results and limitations](docs/verification/public-deployment.md) |

**Current status:** publicly deployed working MVP. The app, API and processing worker run together on Render Free. Supabase provides authentication, database and private audio storage. Voice processing uses real Sarvam APIs.

## Latest progress — 29 December 2026

Today's work covers deployment readiness, documentation and developer handover:

- Rechecked the public app, demo page and health endpoint: all returned **200** after the homepage retry.
- Confirmed anonymous family-data access remains blocked with **401**.
- Confirmed the public demo supports MP4 byte-range requests with **206** and the expected video file header.
- Recorded the first homepage request's 45-second timeout and the successful warm retry in [today's availability evidence](docs/verification/readiness-2026-12-29.json).
- Added a [developer handover](docs/handover.md) with important files, completed functionality, remaining checks and free-service constraints.
- Updated the README and build log while preserving the earlier feature milestones and verification scope.

These were read-only availability checks; authenticated voice processing and the full AI pipeline were not rerun today. No Sarvam processing calls or credit purchases were made.

## Release milestone — 28 December 2026

- Deployed the complete app over HTTPS, making it accessible from a phone independently of the developer's PC.
- Enabled family-language selection across eleven languages, with localized recipient text and spoken instructions.
- Added password sign-in for testing without repeated authentication emails, and configured the public sign-in callback URLs.
- Verified the hosted recording, editable review, approved audio, private card, recipient reply, Family Thread, call-preparation, revocation and deletion journey.
- Recorded **24 distinct passing public browser checks**, including a real English–Hindi family loop on the cloud worker.
- Created and published a **60-second, 1080p product demo** with real app footage, green-and-white text highlights, original instrumental music and no narration.
- Updated the project documentation with live links, setup instructions, evidence and remaining work.

The demo uses a separate synthetic account and synthetic voice samples. Those demo accounts and their stored recordings were cleaned up. Personal family data and login credentials are not published.

## How it works

1. **Add your people:** enter a name, relationship, preferred language, form of address and optional phone number.
2. **Record:** give consent and record a short voice note. Preview or retry it before processing.
3. **Review the meaning:** edit the transcript or translation and inspect the back-translation. Confirm each detected date or intentionally leave it undated. Edits require approval again.
4. **Approve and share:** create translated audio from the approved revision, then share a private, expiring voice-card link.
5. **Listen and reply:** the recipient opens the card without login, plays the original and translated audio, and records a reply using large controls and localized guidance.
6. **Follow up:** read and hear the translated reply. Family Thread topics include source quotes, translated quotes, date status and source audio. Edit, dismiss, keep open, mark followed up or reopen topics.
7. **Call with context:** review open topics before opening the device dialer. Follow-up status remains under the sender's control.

## Implemented features

- Responsive mobile navigation and a desktop family-list, chat and Family Thread layout.
- Mobile/Desktop presentation switch that preserves the selected family member and current work; hidden on real phones.
- Original and AI-translated voice players, saved notes and protection for unsaved edits or recordings.
- Editable transcript, translation and back-translation review; explicit date decisions and revision-based approval.
- Processing feedback, retry/error states, microphone-denied guidance and offline recovery.
- Private seven-day cards with copy/share/preview and revocation controls.
- No-login recipient playback, reply recording, preview and retry.
- Source-grounded Family Thread suggestions and manual topic lifecycle controls.
- Call preparation, optional phone-number storage and durable message/reply/audio deletion.

### Text and photo messages

- Type a message in the chat composer or attach a JPEG, PNG or WebP photo up to 5 MB. A photo can include a caption. Drafts are kept while switching family members in the current session.
- Send saves the message to that family conversation. Choose **Share** on the saved message to create a private, seven-day recipient link. Copy it, open the device share menu when available, or preview it. Reopen Share to revoke links.
- Recipients can view the text or photo without signing in and send a text reply. Replies appear in the sender’s conversation after refresh. Delete removes the message and its associated links and replies.
- Text and photos are shared as entered. This feature does not translate text, analyse photos, create audio or call Sarvam. It uses the existing Supabase storage and database quotas.
- Verification for this revision includes 73 backend unit checks, a successful frontend production build and typecheck, and an isolated text/photo, private-card and typed-reply integration check. Temporary test records were removed. The Render service has automatic deployment disabled, so this revision needs a manual deployment to appear on the live site.

## Languages and Sarvam integrations

The app enables **English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu**. Auto-detected/code-mixed speech is also available; Hinglish is not counted as a separate twelfth language.

| Sarvam product | Configured model | Role in BaatCheet |
| --- | --- | --- |
| Saaras | `saaras:v4` | Speech recognition |
| Mayura / Sarvam Translate | `mayura:v1` | Translation and back-translation |
| Bulbul | `bulbul:v4-flash` | Translated speech and fixed spoken guidance |
| Sarvam 105B | `sarvam-105b-conversations` | Source-grounded follow-up topics and date-expression extraction |

Model/voice configuration is in [config/sarvam-models.json](config/sarvam-models.json); the shared language catalog is [config/languages.json](config/languages.json). Malayalam and Odia currently use a shared multilingual voice persona. API integration success does not establish native-speaker accuracy.

## Verification

These are recorded results from different verification stages, not one combined test run.

| Check | Result | What it establishes |
| --- | --- | --- |
| 29 December availability recheck | Passed after homepage retry | App/demo/health 200, anonymous family access 401, MP4 range 206; read-only scope |
| Backend unit checks | 64 passed | Local rules, schemas and processing safeguards |
| Real Sarvam provider matrix | 11/11 languages passed | Earlier provider-level checks with synthetic speech |
| Authenticated API/worker round trips | 11/11 languages passed | Earlier locally exercised app flows using hosted services |
| Public browser checks | 24 distinct checks passed | Hosted app checks, including the complete real English–Hindi family loop; some UI/error/locale contracts use explicit stubs |
| Public authentication redirect | Passed | Supabase returned a valid session redirect to the public app without sending an email |
| Public video | Passed | 60-second, 1920×1080 playback; MP4 byte-range requests return 206 |

The public family-loop check covered recording, editing and re-approval, audio playback, saved-note persistence, layout switching, offline recovery, sharing, recipient microphone-denied recovery and replies, topic actions, call preparation, revocation and deletion. It ran with no local worker processing its jobs.

Today's evidence: [29 December availability record](docs/verification/readiness-2026-12-29.json). Earlier evidence: [public deployment](docs/verification/public-deployment.md) · [structured public results](docs/verification/public-deployment-results.json) · [earlier multilingual checks](docs/verification/chat-multilingual-results.md) · [demo playback results](docs/verification/demo-video-results.json).

## Try it

Start with the [public demo](https://baatcheet-qeu0.onrender.com/demo), which needs no account.

The sender workspace requires a confirmed Supabase account. Choose **Sign in → Password** to avoid requesting an email for every test. Existing test credentials stay private; they are not included in this repository. See [password sign-in](docs/password-sign-in.md). Recipients need only a valid shared card link.

### Judge access

A separate reviewer workspace contains a synthetic family member, **Dadi (Sample)**, and a saved English-to-Hindi voice note. The note is labelled **Sample data**. The reviewer login is shared privately with judges by the team and is deliberately excluded from this public repository.

1. Open the [live app](https://baatcheet-qeu0.onrender.com/).
2. Choose **Sign in → Password**, then enter the privately supplied reviewer email and password. No email code is needed.
3. Select **Dadi (Sample)** to open the saved note and play its original and translated audio. Use **Saved notes** to reopen it.
4. To test recording or translation, allow microphone access on HTTPS and follow the consent and review steps. New processing uses the team's available Sarvam credits.

The reviewer workspace is shared between judges, so changes may be visible to other reviewers. Please use synthetic content. If the free host is asleep, allow about a minute or longer for the first load. The [public demo](https://baatcheet-qeu0.onrender.com/demo) remains available without login.

On a phone, open the HTTPS live-app URL and allow microphone access when recording. Physical-device testing is still pending; automated phone layouts and browser media flows have been checked.

## Local development

Requirements: Node.js, Python 3.11+, FFmpeg/FFprobe, a configured Supabase project and a Sarvam API key with available credits.

1. Follow [sender setup](docs/sender-setup.md) to install dependencies, apply database migrations and configure private audio storage.
2. Copy `.env.example` to `.env`, and `frontend/.env.example` to `frontend/.env.local`. Fill in the required settings. Keep server secrets out of browser environment variables and Git.
3. For the configured Windows workspace, run:

```powershell
.\Start-BaatCheet.cmd
```

Open `http://localhost:3000/`. Stop the local services with:

```powershell
.\Stop-BaatCheet.cmd
```

See [complete deployment setup](docs/deployment.md) for the Docker image, service configuration and environment-variable contract.

## Hosting and usage limits

The current deployment uses one **Render Free** service and the existing **Supabase Free** project. No paid hosting resources or credit purchases were added.

Render's free service sleeps when idle, which also pauses its cohosted worker. Opening the site can take about a minute or longer while it wakes. Stored data remains in Supabase. Sarvam processing uses the account's available credits; free hosting does not provide unlimited free AI usage. See [deployment details](docs/deployment.md).

## Remaining work

- Physical Android/iPhone recording, playback and native share-sheet checks.
- Native-speaker review of translations, voices and recipient guidance across all enabled languages.
- Older-adult usability testing and a broader evaluation using varied family conversations.
- Actual email inbox delivery and a human email-link journey.

Automated checks do not guarantee translation correctness. The full voice flow was rerun publicly for English–Hindi; the eleven-language voice matrix was verified earlier through locally exercised integrations. That matrix covers English ↔ each enabled language; every possible language pair has not been independently tested.

## Project documentation

- [Developer handover and next priorities](docs/handover.md)
- [Implemented UI and UX](docs/UI-UX-README.md)
- [Multilingual integration](docs/multilingual-chat.md)
- [Voice cards, replies and Family Thread](docs/family-loop.md)
- [Build progress and evidence](docs/build-progress.md)
- [Historical design notes and API contracts](PROJECT-SPEC.md)

Final hackathon submission, the official leaderboard stage and awarded points have not been verified by this repository. Progress and leaderboard points are subject to organizer review. This README records completed work and verification; it does not claim points have already been awarded.
