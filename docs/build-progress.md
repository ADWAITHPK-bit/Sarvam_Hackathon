# Build progress and leaderboard evidence

Only claim integrations verified by actual runs. The phase-one report records the exact models, request IDs where supplied, timings, labelled synthetic samples and any failures. Human review remains a separate gate.

## Build sequence

1. Hindi provider pipeline and fixed prompt review (phase one).
2. Authenticated sender recording and mandatory translation review.
3. Expiring voice cards and linked replies.
4. Source-grounded Family Thread and manual follow-up.
5. Deployed end-to-end checks, 20-case language evaluation and human usability review.

Tamil is optional and begins only after the full Hindi flow passes. API success on synthetic speech is not proof of accuracy on family recordings.

## 26 December — incremental sender improvement

The previous submission covered recording and translation review. The new increment makes saved voice notes accessible below the main workflow on phones and desktop, with reopen/playback, status labels, loading/empty/error feedback, refresh/retry, and explicit protection for unsaved edits or recordings. TypeScript, the production build, and three browser checks passed, including the real-service synthetic sender flow. See [submission copy, verification and screenshots](submission-2026-12-26.md). No external submission or earned points are claimed by this entry.

## Family-loop implementation

Private card sharing, Hindi recipient replies, Family Thread, call preparation and deletion are implemented locally. Verification passed 38 unit checks, 2 hosted lifecycle checks and 3 browser checks; evidence is recorded in [the family-loop guide](family-loop.md). Public deployment and human evaluation remain separate.

## Points to track — updated live rules

The live scoring page was revised after the original 100-point table. It now has no overall maximum; the old caps should not guide submission planning.

| Item | Current published points |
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
