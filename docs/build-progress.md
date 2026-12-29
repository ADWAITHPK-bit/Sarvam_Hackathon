# Build progress and leaderboard evidence

Only claim integrations verified by actual runs. The phase-one report records the exact models, request IDs where supplied, timings, labelled synthetic samples and any failures. Human review remains a separate gate.

## 29 December — availability checks and developer handover

- Public app, demo and health endpoint returned 200 after the homepage retry; anonymous family access returned 401; MP4 byte-range support returned 206.
- The first homepage request exceeded 45 seconds. Its failure and the successful warm retry are both retained in [the read-only verification record](verification/readiness-2026-12-29.json).
- Added [developer handover](handover.md), covering code entry points, existing functionality, pending human checks and free-service constraints.
- Refreshed the README without redating the 28 December feature/deployment work.
- No authenticated recording/translation flow was rerun, no Sarvam processing calls were made, and no credits or paid resources were purchased.

This is documentation and operational-readiness work. Final-submission status, official stage changes and earned points are not verified by this commit.

## 28 December — public app and demo published

- Live app: https://baatcheet-qeu0.onrender.com/
- One-minute demo: https://baatcheet-qeu0.onrender.com/demo
- Public checks: 24 distinct browser checks passed, including the real English–Hindi family loop with the cloud worker. Locale/error contracts include explicit stubs; eleven-language voice integration evidence comes from the earlier local matrix.
- Supabase public sign-in URLs configured; password login and a real confirmation redirect verified without sending mail.
- Demo: 60 seconds, 1080p, real app footage, original instrumental music, no people or narration. Native browser playback and MP4 byte-range support verified on the public site.
- Hosting remains the existing Render Free and Supabase Free setup. No credit purchase or paid hosting resource was added.
- README refreshed with reviewer links, setup steps, evidence and remaining work; older design contracts retained in [PROJECT-SPEC.md](../PROJECT-SPEC.md).

See [public deployment evidence](verification/public-deployment.md). Physical-phone checks, native-speaker accuracy, older-adult usability and actual inbox delivery remain pending. Organizer review and awarded points are not verified here.

## Build sequence

1. Hindi provider pipeline and fixed prompt review (phase one).
2. Authenticated sender recording and mandatory translation review.
3. Expiring voice cards and linked replies.
4. Source-grounded Family Thread and manual follow-up.
5. Deployed end-to-end checks, 20-case language evaluation and human usability review.

The original Hindi-first scope is now extended, at the owner’s request, to the eleven-language voice-to-voice intersection. See [current multilingual work](multilingual-chat.md). API success on synthetic speech is not proof of accuracy on family recordings.

## Earlier local chat and multilingual increment

The sender now uses the requested dark chat layout with a family list, voice-note bubbles, three-panel review and Family Thread. The desktop presentation switch can show a centred phone frame while preserving the selected member and source language. Phone widths use one screen at a time. The recipient card has localized text and pre-generated spoken instructions for all eleven shared model languages.

Verified so far: 64 unit checks, eleven real provider matrix cases, all eleven real authenticated API/worker language round trips, and 22 distinct browser checks, including the completed real family loop. Eleven of the browser checks explicitly stub recipient documents and load real static WAV assets. The Linux Docker image build and local 512 MiB/0.1 CPU smoke checks passed. The final real browser family-loop rerun passed in 6.9 minutes. The initial English API topic assertion and proxy-header assertion failures and their corrected reruns are preserved in the [verification record](verification/chat-multilingual-results.md).

No public deployment, human language-quality certification, progress-post submission or earned points are claimed by this increment.

## 26 December — incremental sender improvement

The previous submission covered recording and translation review. The new increment makes saved voice notes accessible below the main workflow on phones and desktop, with reopen/playback, status labels, loading/empty/error feedback, refresh/retry, and explicit protection for unsaved edits or recordings. TypeScript, the production build, and three browser checks passed, including the real-service synthetic sender flow. See [submission copy, verification and screenshots](submission-2026-12-26.md). No external submission or earned points are claimed by this entry.

## Earlier family-loop implementation

Private card sharing, Hindi recipient replies, Family Thread, call preparation and deletion are implemented locally. Verification passed 38 unit checks, 2 hosted lifecycle checks and 3 browser checks; evidence is recorded in [the family-loop guide](family-loop.md). Public deployment and human evaluation remain separate.

## Historical scoring reference

The table below records the rules consulted during the earlier build. Confirm the current rules on the official page before relying on individual point values; organizer review determines awards.

| Item | Recorded points (historical) |
| --- | --- |
| Progress | Started 10 → Building 30 → Shipped 50; keep the latest stage total |
| Sarvam products | 10 each for the first three genuinely used products, then 5 each |
| Commit days | 5 per build day; an additional 15 for committing on all five days |
| Project assessment | Up to 50: functionality, Sarvam depth, usefulness, originality and polish, each 0–10 |
| Indian languages | 2 per language working in the app, up to 10 languages |
| Live app | 10 once for a publicly usable link |
| Demo video and README | 10 for a working-project video, plus 5 for clear setup instructions |
| Social posts | 4 each, up to five per day; count resets at midnight IST |
| Product feedback | 10 once for detailed feedback using the registered email |

Source: [official scoring page](https://www.sarvam.ai/year-end-hackathon#points), checked during this build. The leaderboard contributes 10% of the final result; judges review the other 90%. Organizer approval determines awards. No scores are claimed as earned by these files.

Our provider checks verify four product integrations, but language support at the provider level is not a completed app or a deployed demo. Report the current implemented milestone accurately.

Human tasks: report verified progress with the registered Luma email, submit each genuine social post separately, provide firsthand product feedback, and follow Discord's separate final-submission instructions. No leaderboard form, social post or feedback submission has been sent by this code.
