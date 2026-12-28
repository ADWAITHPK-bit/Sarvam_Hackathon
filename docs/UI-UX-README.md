# BaatCheet — Implemented UI and UX

This README describes the runnable application in `frontend/`, including the chat redesign and multilingual integration. The saved HTML in `reference/` remains a separate reference. The app uses real Supabase authentication, private storage, browser recording and Sarvam processing. It does not simulate successful recordings, translations or authentication.

## Sender layout

One sender URL, `/`, contains both layouts and the same React state. The desktop presentation has a narrow navigation rail, family list, conversation and Family Thread. Medium desktop widths show the thread as a separate pane when requested. The conversation and thread have independent scrolling. The header and microphone composer stay in place.

The **Mobile / Desktop** control above the sender app switches to a centred phone-width frame or restores the full desktop. It keeps the selected member, opened note and current review. At phone widths the control disappears and the app shows one screen at a time: family chats, conversation or thread. Back arrows connect these screens. No layout toggle appears on `/card`.

The visual style follows the supplied dark chat reference: neutral charcoal surfaces sampled from the reference (#161717 and #1D1F1F), muted grey metadata, bright green #25D366 actions, rounded avatars, a green sent bubble and a charcoal received bubble. BaatCheet keeps its own wordmark, icons and subtle dot background.

## Sign-in and empty state

A signed-out desktop shows a welcome conversation and empty family list. Mobile starts with the empty chat list and a sign-in action. The microphone composer and add-member actions open the real sign-in dialog. No fake chat history or guest account is inserted.

The dialog defaults to email/password sign-in, which sends no sign-in email. A key icon in the signed-in family list opens Password settings for the current account. A separate Email link tab uses the existing sign-in-link or optional-code flow, with a resend cooldown and clear email-limit feedback. See [free password testing](password-sign-in.md). Link requests return to the origin currently serving the app. The callback establishes the real session and removes credentials from the URL. The optional code field is for codes actually included in the email; no fixed test code is supplied.

## Family list and adding a member

The list shows each member's avatar initial, name, relationship, native language, latest voice-note preview and date, and open-topic count. Search matches names, relationships and language names. A selected chat is highlighted. The count represents open conversation topics, not unread messages.

The add dialog collects name, relationship, language, form of address and optional phone number. Language choices are English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. The shared catalog is `config/languages.json`.

Switching members keeps saved data and changes the current conversation. Unsaved text or an unsubmitted recording prevents an accidental switch and explains how to continue. Signing out clears the current in-memory family and recording state.

## Conversation and saved voice notes

Saved notes appear as conversation bubbles: outbound on the right, inbound on the left. Each shows the recording date, processing/review status, transcript excerpt, language pair, revision and open action. Synthetic notes carry **Sample data**. Original and AI translation controls load the available private audio on demand. Audio players are real browser players; only one plays at a time.

The list shows up to four recent notes initially and can expand to the most recent twenty. Refresh, loading, empty, offline error and retry states are present. Opening a note fetches its latest saved revision. Opening another note while text or recording changes are unsaved requires a discard decision.

The footer composer starts a new voice-note workspace and scrolls to it. It protects unsaved work. The large microphone in the workspace starts actual recording after consent.

## Recording

The panel names the recipient and their target language. The sender can select any of the eleven source languages or auto-detect/code-mixed speech. Auto-detection uses English for sender review; an explicit source language is also the back-translation language.

Consent is required before microphone access. The browser records actual audio, displays the running timer and offers Stop. Recordings are capped just below thirty seconds to allow for encoder padding. A completed capture can be replayed, recorded again or submitted with **Translate & review**. Recording language is locked after capture so the recording cannot silently be relabelled.

Microphone-denied, missing microphone, unsupported browser/format and processing/network errors are visible. Processing shows actual job stages and supports retry or resumed polling. No generated text is presented as a successful result after a failed request.

## Translation review

Wide desktop review uses three adjacent panels: original transcript, editable AI translation, and back-translation. Narrow screens stack them. The original recording is available beside the text. Language names and script tags come from the actual saved message.

Saving a transcript correction reruns translation and back-translation. Saving a translation correction refreshes the back-translation. Any edit invalidates prior approval, generated audio and shared links. The user must review the new revision again.

Recording date/timezone can be corrected. Date expressions are grounded in the original transcript across languages. Calendar suggestions never count as confirmation. Each expression must be confirmed with a calendar date or explicitly left undated. Ambiguous native-language expressions receive no guessed due date.

The sender checks an acknowledgement covering meaning, names, numbers and dates, then chooses **Approve & create [language] audio**. The resulting audio is labelled AI-generated. Incoming replies instead show original audio, translated text, back-translation and a clearly labelled AI spoken translation; they cannot be approved or shared as an outgoing card.

## Sharing and privacy

Sharing appears inside the selected conversation after the outgoing audio is approved. The user enters the sender name shown to the recipient and creates a seven-day private link. Copy, system sharing, recipient preview, active/expired/revoked status and revocation are available. Anyone holding an active capability link can listen and reply; recipients do not log in.

The saved message fixes the language pair used by its card. A later change to the contact cannot change the approved audio or language of replies to that card.

Deleting a message requires confirmation. Access is blocked immediately; a durable worker removes cards, related replies, topics and audio. Cleanup progress and retry are available. Credentials and raw capability links are excluded from verification artifacts.

## Family Thread and calls

Desktop keeps the thread at the right of the conversation. Mobile opens it as its own screen. Each topic contains a suggested question, exact original-language quote, AI quote translation, date status, recording date and source-audio control. Quotes retain their message's language even if the family contact changes later.

The user can edit the suggested title/question, open its source and dates, dismiss, mark **Followed up**, **Keep open**, or reopen a closed topic. Quotes and their translation remain linked to the source and cannot be manually replaced as though they were original evidence.

The call icon opens **Before calling**. It lists open topics, preserves uncertainty around dates, and allows an optional phone number to be saved. **Call** opens the device dialer through a `tel:` link. Starting a call never closes topics automatically.

## Recipient `/card`

The no-login card uses the recipient's language for labels, consent, instructions and recoverable errors. It retains a light, high-contrast surface with large type and one huge primary action per step: **Play → Reply → Stop → Send**, with Record again after capture. Playback distinguishes the original voice from the AI translation. Spoken instructions are pre-generated fixed files in `frontend/public/prompts/`; opening a card does not generate instructions through AI.

The card supports original/translated playback, permission help, listening back before send, send progress, delivery/translation failure and retry. Expired, revoked and invalid links show an unavailable state. Tokens are removed from the visible URL when session storage is available; full-link handoff remains available. A storage-denied browser keeps the capability in the fragment and explains how to retain the full link.

## Verification and remaining quality work

See [multilingual implementation and evidence](multilingual-chat.md). New recipient locales and spoken instructions were machine-localized; native-speaker review remains pending. Malayalam and Odia currently use a verified shared multilingual v4 persona. Public HTTPS deployment, physical phone testing and older-adult usability evaluation remain separate work. Localhost only serves the computer running the app.
