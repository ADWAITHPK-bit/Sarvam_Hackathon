# BaatCheet — Current UI/UX README

This document explains the interface that is currently implemented in the runnable Next.js application under `frontend/`. It describes the actual sections, controls, layouts, and state changes in the source code, rather than the product vision or proposed features.

The implemented journey is **sign in → add/select family → record → review → approve → share → recipient listens/replies → sender reviews the reply and follows up**. It uses real service integration, not simulated recordings or translations. See [family-loop implementation and verification](family-loop.md) for backend and recipient details.

The separately saved HTML prototype at `reference/baatcheet-prototype.html` is a local reference artifact. Its particular chat layout and presentation toggle are not integrated into the Next.js app. The app now has its own implemented recipient card, sharing, replies and Family Thread. This README keeps that distinction explicit.

## 1. Overall page structure

The sender interface lives on `/`. Recording, processing, and review happen through conditional sections on the same page, rather than separate page routes.

On a wide screen, the structure is:

```text
Fixed left sidebar | Top bar
                   | Introduction
                   | Setup/error notice, when applicable
                   | Main workflow       | Supporting content
                   | Record/review       | Encouragement card
                   | Processing status   | Translation explanation
                   | Reassurance         |
                   | Saved voice notes   |
                   | Footer
```

Sign-in and add-family forms open as dialogs over the page. Opening an existing note replaces the recording area with that note's review area.

## 2. Actual visual design

The current application uses a cream background, forest-green actions, sage details, and muted orange highlights. Its main surface is a recording/review workspace rather than a conversation with message bubbles.

| Element | Implemented appearance |
| --- | --- |
| Page background | Warm paper, `#F8F7F2` |
| Main green | Pine, `#234C40` |
| Dark green token | `#193B32` |
| Main text | `#293D35` |
| Muted text token | `#7C8279`, with additional component-specific muted shades |
| Divider token | `#E6E7DE` |
| Brand accent | Muted orange, `#D3824B` |
| Left sidebar | Pale sage, `#F0F1E9` |
| Main panels | Off-white, `#FFFEFA`, fine borders, subtle shadows |
| Main headings and wordmark | Georgia / Times New Roman serif stack |
| Controls and body copy | Arial / Helvetica sans-serif stack |
| Icons | Lucide line icons, including flower, microphone, heart, globe, and shield |

The brand is a flower icon in a rounded green square beside **BaatCheet.**, with an orange full stop. Cards have rounded corners, and many labels use small uppercase text with letter spacing.

## 3. Left sidebar — navigation and family selection

The desktop sidebar stays fixed along the left edge.

### Brand and workflow shortcut

- The brand links to `/`.
- The tagline reads “A LITTLE CLOSER, EVERY DAY”.
- The active navigation item is **A little update**, with a microphone icon and a **NEW** badge.
- Clicking this item scrolls to the composition area. It does not open a separate screen.

### Your people

- **YOUR PEOPLE** has a plus button for adding a family member.
- Signed-out users are directed to sign-in first.
- Each existing member shows an initial-based circular avatar, their name, and **Hindi · हिंदी**.
- Avatar colors rotate between three styles.
- The selected person has a shaded background and a small green dot.
- Selecting a person loads their message history.
- Sidebar member switching is disabled while processing, recording, or displaying a current message. **New voice note** clears the current message before another member can be selected.

The empty state says “A familiar voice starts with someone you love” and provides **Add your first person**.

The bottom of the sidebar contains decorative copy, “It doesn’t have to be a big update. Just a little of you.”, and a shield with “Made for your family.” These are informational, not additional navigation.

The sidebar also shows the open-topic count when it is nonzero. Relationship details and last-note previews are not currently shown there.

## 4. Top bar — context and account access

The top bar contains:

- A breadcrumb: **Your family space / A little update**.
- A language chip: **English → हिंदी**.
- **Sign in**, or **Sign out** when a session exists.

The language chip describes the current build. It is not an interactive language switcher. There is no Mobile/Desktop preview toggle.

## 5. Introduction and supporting copy

The main heading reads:

> A little of your day.<br>
> A lot closer to home.

Above it is “LESS DISTANCE. MORE BAATCHEET.” Below it is “Say it your way. We’ll help them hear it in theirs.”

A rotated circular flower stamp says “A VOICE NOTE CAN BE A HUG.” This is decorative. This introduction remains part of the page as the workflow changes.

## 6. Setup and error notices

When frontend Supabase configuration is missing, a notice explains that sign-in must be configured before recording and review can be saved. **Connection details** opens the setup version of the sign-in dialog.

Application and microphone errors appear in a separate notice with alert semantics. It includes an error-dismiss button. That button clears the page-level error; recorder errors are held separately and are reset by the recorder's reset/start behavior.

This is an actual configuration-dependent application: there is no guest session, fabricated family history, or automatic sample-data fallback.

## 7. Sign-in dialog

With Supabase configured, the dialog title is **Your family space awaits.**

1. The user enters a required email address.
2. **Send sign-in email** requests a Supabase email and explicitly sets the return address to the current app origin.
3. The default email contains a confirmation/sign-in link. Opening it on the same computer returns to the app, where the SDK establishes the real session. The dialog also shows a numeric-code field (6–8 characters) for email templates that include a code.
4. **Open my space** verifies an entered code. An established session also closes the dialog automatically, including sign-in through an email link.

The email field is locked after the email is requested. The dialog explains that users should click the email's confirmation button or enter a code only if the email includes one. **Use a different email / resend** returns to the email-entry step; another submit requests the email. It is not a resend countdown.

Busy states disable submission and show a spinner. Provider errors appear inside the dialog.

Without configuration, the title becomes **Connect your family space.** and the dialog explains the environment settings, database migration, and worker requirements. It links the user conceptually to the local setup guide through its displayed path.

## 8. Add-family dialog

The dialog title is **Who’s on your mind?** It contains:

| Field | Actual behavior |
| --- | --- |
| Their name | Required; maximum 80 characters; example “Dadi” |
| Relationship | Grandmother, Grandfather, Mother, Father, Sibling, or Someone special |
| What you call them | Required; maximum 80 characters; example “Dadi ji” |
| Phone number | Optional; saved for the call-preparation dialer link |

**Add to my people** saves the member through the API. On success, the family list reloads, the new member becomes selected, and the dialog closes.

Hindi is fixed in this build: there is no target-language picker. The optional phone field is saved with the member and can also be updated in call preparation.

The dialog has a close button and supports Escape and backdrop dismissal. Errors remain inside the form.

## 9. Workflow indicator

The main column begins with **1 Record → 2 Review → 3 Listen**.

- Record is current before a message/job exists.
- Review becomes current when a message exists and is not ready.
- Listen becomes current when the message is ready, with the preceding steps marked complete.

This is a status display, not clickable step navigation. It is driven by message/job state rather than an independent stepper controller.

## 10. Recording panel

The panel heading is **What’s on your mind?**, with “THE SMALL THINGS COUNT” and an **Up to 30 sec** badge.

### Recipient row

The row shows **For**, a family-member selector, and **in Hindi हिंदी**. Without members, it shows **Someone you love**, which opens family setup or sign-in as appropriate.

The selector is locked during processing, recording, and after a recording has been captured.

### Microphone area

A large circular microphone sits in a dashed, softly shaded recording area.

| State | What the user sees |
| --- | --- |
| Idle | “Your voice. Their favourite sound.” and a microphone button |
| Requesting permission | A loading spinner in the button |
| Recording | “We’re listening.”, a stop icon, elapsed time, and a progress bar |
| Captured | “A little of you, captured.”, an audio player, and **Record again** |

Recording changes the area to a warm orange tone and animates the microphone's surrounding ring. The microphone action checks for sign-in, a selected member, and consent before starting capture.

This uses real browser microphone access and `MediaRecorder`. Compatible formats are chosen from WebM/Opus, MP4, and Ogg/Opus. Capture stops around 29 seconds to leave room for encoder padding under the advertised 30-second maximum.

### Recording options and consent

- **Speaking in** offers English / Hinglish, English, and Hindi.
- A supporting note says the original voice stays with the message; it is hidden at some narrower widths.
- The consent checkbox explicitly allows the recording and text to be processed by Sarvam AI.
- Consent is required before recording starts, and the checkbox is locked during recording and processing.

After capture, the browser audio control supports listening back. **Record again** clears the current recording and consent. **Translate & review** is enabled only when there is a recording, a member, consent, and no active work.

The footer says **Review before anything is shared.**

## 11. Processing feedback and recovery

Submitting audio uploads it and starts polling the processing job approximately every two seconds. A status card shows a spinner, a stage label, and “Your original recording is safe. This can take a moment.”

The defined stage labels cover queueing, recording preparation, transcription, Hindi translation, English back-translation, date detection, approved Hindi speech generation, and completion.

- A failed job offers **Retry processing**.
- After five consecutive polling failures, the page reports an interrupted connection and offers **Resume checking progress** for a known unfinished job.
- The interface explains that processing can continue on the server during an interrupted connection.
- Network upload failures tell the user that the recording is still present and can be retried.

These are real request/job states, not demo timers.

## 12. Review panel

The recording panel is replaced by a review panel titled **Your words, across languages.** Its badge shows **Version N**.

It identifies the selected family member and explains that the user should check the English back-translation even if they cannot read Hindi. An original-audio player appears once that recording is loaded.

### Original transcript

- Label: **WHAT YOU SAID / Original transcript**.
- Editable textarea, limited to 1,000 characters.
- **Save & translate again** submits a source correction and starts processing again.
- Saving is disabled when the text is empty, unchanged, or work is active.

### Hindi translation

- Label: **WHAT THEY’LL HEAR / Hindi · AI-generated**.
- Editable Hindi textarea, limited to 1,000 characters.
- **Save & check in English** submits a translation correction for a fresh back-translation.
- Saving the translation is also blocked while the original transcript has unsaved changes.

### English back-translation

A separate block below the two text panes is labeled **BACK IN ENGLISH · AI-GENERATED**. It is read-only.

Typing in either editable pane clears the review checkbox. While edits are unsaved, the back-translation block changes appearance and says that changes must be saved before a fresh back-translation and approval.

On desktop, there are **two side-by-side editable panes, with the back-translation below**. The app does not currently use three side-by-side review panels.

### Sample-data label

When the current message has `is_seed: true`, the review panel displays **Sample data · not a real family message**. This label is conditional; it is not a persistent app-wide badge.

## 13. Recording reference-time editor

A collapsible **Check reference time** section shows when the recording was made and its timezone.

Expanding it reveals:

- Recording time, explicitly labeled UTC.
- Recording timezone, with `Asia/Kolkata` as an example.
- **Save reference & review again**.

The explanation connects the recording date/timezone to relative-date suggestions. Saving the reference starts processing for a new review version and clears the review confirmation. This editor is disabled while processing or while text edits are unsaved.

## 14. Date review

If date expressions exist, the panel displays **A quick check on dates**. It explains that “kal”, weekdays, and dates without a year need a decision.

Each date item contains its source quote, suggested candidate dates, a date input, **Confirm date**, and **Leave undated**.

| Status | Visible label |
| --- | --- |
| Pending | Needs your decision |
| Confirmed | Confirmed, followed by the chosen date |
| Unresolved | Intentionally left undated |

Suggested dates are explicitly described as suggestions. The user can choose a confirmed date or intentionally leave the expression unresolved. Both count as a decision; a pending date blocks approval.

Date controls are disabled during processing, with unsaved text edits, and outside the `needs_review` state. Saving a date decision clears the review checkbox.

## 15. Approval and completed audio

In the review state, the user must check:

> I’ve checked the back-translation, names, numbers and dates. This is what I mean to say.

**Approve & create Hindi audio** is disabled while processing, while text edits are unsaved, while that checkbox is unchecked, or while any date remains pending.

Approval starts speech generation. Once ready:

- The heading becomes **Ready for a little connection.**
- A green block displays **Approved Hindi audio**.
- The audio is labeled **AI-generated voice · version N**.
- A native audio player appears once the audio has loaded.
- The footer says **Saved to your family space**.
- The panel points to the private voice-card sharing section below. It becomes available for approved outbound audio.

**New voice note** clears the active message, recorder, review confirmation, processing display, errors, and consent. It returns to recording; it does not delete the saved note.

## 16. Supporting content and saved notes

The right column holds supporting content, not a Family Thread. Saved notes are a separate section in the main column.

### Encouragement card

This beige card includes a flower, “NO PERFECT WORDS NEEDED”, the example “Had lunch yet?” and “Say a little. Mean a lot.” It contains no action controls.

### Translation explanation

**A SMALL NOTE ON TRANSLATION** explains that the original voice remains alongside a labeled Hindi voice and that the sender checks the meaning before speech is generated. Its final line is **Familiar first. Translated second.**

This supporting column is hidden at viewport widths of 950px or less. Saved notes live in the main column and remain accessible at those widths.

### Saved voice notes in the main column

The **Saved voice notes** section appears below the main workflow for a signed-in user with a selected family member, including on mobile. Its subtitle identifies the family member and explains that a note can be reopened to review or listen.

- Cards show a recording date, a two-line transcript preview, a friendly processing/review status, and the message version.
- Seed messages have a visible **Sample data** label.
- The currently opened note is highlighted and marked **Open now**, with an accessible current-item attribute.
- Four cards appear initially. **Show all N notes** expands the list returned by the API, up to the 20 most recent notes for that family member; **Show fewer notes** collapses it.
- Desktop uses a two-column card grid; phones use one column.
- Loading, no-note, and request-error states are explicit. **Refresh** and **Try again** reload the actual authenticated list.
- Opening a note fetches its current message/job information, then restores the transcript, Hindi translation, back-translation, original recording, and approved audio when available. Focus moves to the review panel.
- Buttons are disabled during recording or active work. Opening a note with unsaved text edits or an unsubmitted recording requires a dialog choice: **Keep working** or **Open saved note**.
- Failed detail requests leave the current work intact. Reloading the page retrieves saved notes again from the backend; saved-note availability does not rely on local React history.

## 17. Reassurance row and footer

Below the workflow are three icon-supported statements:

- Meaning stays yours.
- Language meets theirs.
- You’re always in control.

The footer reads **Little notes. Lasting connections.** and **Made with care, powered by Sarvam AI**. These elements are informational.

## 18. Responsive behavior

| Viewport | Actual layout change |
| --- | --- |
| Above 1500px | Increased main spacing, wider supporting column, taller recording area |
| 1150px or less | Narrower sidebar, reduced spacing, narrower supporting column |
| 950px or less | Supporting column disappears; main content becomes one column beside the sidebar |
| 680px or less | Sidebar becomes a top brand strip; its people list/navigation disappear; workspace becomes full width |
| 680px or less | Transcript and translation stack; original-audio row stacks; panel footer wraps; language chip is hidden |

The mobile app remains a vertically scrolling sender workspace. It does not become a separate family-list/chat navigation flow or a centered phone preview. The recipient selector and add-person control in the recording panel remain the mobile entry points for choosing/adding a family member.

## 19. Accessibility and interaction details

- Controls have visible keyboard-focus outlines.
- Icon buttons have accessible labels for important actions.
- The recording meter exposes progressbar values.
- Processing uses a live status region; error notices use alert semantics.
- Form labels identify their inputs, and Hindi text has language attributes where specified.
- Dialogs use the native `<dialog>` element, with close buttons, Escape handling, and backdrop dismissal.
- Reduced-motion preferences disable animations and smooth scrolling.
- Disabled controls visually indicate their unavailable state.

The code provides these mechanisms, but many supporting labels are styled at 7–10px. The implementation alone does not establish older-adult usability or complete accessibility conformance. Audio uses browser-native controls, whose appearance can vary by browser. A global audio-focus component pauses other audio elements when a player starts, so original, translated and source players do not compete.

## 20. Sharing, recipient, replies, Family Thread and privacy

These features are now implemented as functional sections and a separate recipient route. The visual design remains open to refinement.

### Share this voice note

Below an approved outbound note, the sender enters their display name and chooses **Create private link**. The section provides a selectable link field, Copy link, Share, **Preview recipient card**, active/expired/revoked metadata and Revoke link. Links expire after seven days. Old tokens cannot be recovered after a reload; a new private link can be created. Failed creation retries retain their retry key so the server can rotate a lost-response link safely.

### Hindi recipient page

`/card` has no login or layout toggle. A large **सुनें** button starts spoken guidance, the original voice and the clearly announced Hindi AI translation. Pause/resume and individual audio choices are available. After listening, the recipient consents to processing and uses **जवाब दें → रोकें → भेजें**, with listening back and **फिर से रिकॉर्ड करें** available.

The page handles microphone errors, network errors, processing retry and unavailable/revoked/expired links. Full-link browser/copy controls remain available. The token is held in session storage for same-tab reloads, with a visible fallback if storage is blocked. Exit/unavailability clears accessible token state. Recorded replies stay in memory until submission; an unsent-recording unload warning is provided.

### Replies in the sender workspace

A submitted Hindi reply appears in saved notes as **Reply · Hindi → English**. Opening it shows the Hindi transcript, English translation, Hindi back-translation and original audio. Labels change to identify the family member's words. The sender may correct text, review recording reference time and decide dates. There is no outbound audio-approval action for an inbound reply.

### Family Thread

A main-column section shows the selected member's topics and open count. Each article displays a suggested question, original Hindi quote, AI-labeled English quote translation, date status, recording date and source audio. **Open source / dates** opens the underlying message. Actions are Edit, Followed up, Keep open, Dismiss and Reopen. Editing changes only title/question; original source quotes and translations remain read-only. Refresh also checks the saved-note list for replies.

### Before calling

A native dialog lists open questions and unconfirmed/undated status. It lets the sender save an optional phone number, then use a Call link to open the device dialer. It does not automatically place a call or close topics. After calling, the sender decides which topics were followed up.

### Message privacy

**Delete message → Confirm deletion** blocks access immediately and clears the opened review. A background job removes its cards, related replies, topics and stored audio. Deletion progress is visible. Failed cleanup offers Retry cleanup and can be recovered after reloading the family workspace. Already-downloaded audio cannot be recalled by these controls.

### Remaining presentation/product limits

| Feature | Current boundary |
| --- | --- |
| Chat-style conversation bubbles / three-column desktop chat | The app remains a responsive recording/review workspace |
| Mobile/Desktop preview toggle | Not implemented; actual responsive breakpoints apply |
| Multiple target languages | Hindi only; inbound Hindi replies translate into English |
| Older message pagination | The existing list returns the latest 20 notes |
| Public deployment and human usability/language evaluation | Separate remaining work |

## 21. Source map and verification scope

| File | Responsibility |
| --- | --- |
| [page.tsx](../frontend/src/app/page.tsx) | Sender page, workflow state, dialogs, review, date decisions, history, job polling |
| [globals.css](../frontend/src/app/globals.css) | Palette, typography, components, animation, responsive breakpoints |
| [layout.tsx](../frontend/src/app/layout.tsx) | Root document and page metadata |
| [useRecorder.ts](../frontend/src/hooks/useRecorder.ts) | Real capture, permission handling, timer, replay URL, cleanup |
| [types.ts](../frontend/src/lib/types.ts) | Family, message, date, and job state definitions |
| [api.ts](../frontend/src/lib/api.ts) | Authenticated requests, upload errors, private audio retrieval |
| [supabase.ts](../frontend/src/lib/supabase.ts) | Frontend auth client and configuration detection |
| [FamilyTools.tsx](../frontend/src/components/FamilyTools.tsx) | Sharing, topics, calling preparation and deletion status |
| [card/page.tsx](../frontend/src/app/card/page.tsx) | Hindi no-login recipient playback/record/reply journey |
| [card-api.ts](../frontend/src/lib/card-api.ts) | Narrow card-token API and audio requests |
| [AudioFocus.tsx](../frontend/src/components/AudioFocus.tsx) | One active audio element at a time |
| [interface.spec.ts](../frontend/tests/interface.spec.ts) | Signed-out interface, protected recording, dialog Escape, mobile overflow checks |
| [sender.spec.ts](../frontend/tests/sender.spec.ts) | Configured real-service sender test using synthetic test audio/accounts |

This README describes the current source, including the mobile saved-notes improvement. For the original recording/review run evidence, see [phase-two results](verification/phase2-results.md); for running the app, see [sender setup](sender-setup.md). See the [mobile saved-note evidence](submission-2026-12-26.md) and [family-loop evidence](family-loop.md) for implementation-specific test results and current limitations.
