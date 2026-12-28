import { test, expect, chromium } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

for (const file of ["../.env", ".env.local"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
// Suppress automatic DOM error snapshots, which could include private link hrefs.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";
const sample = path.resolve("../.local/phase1/english.wav");
test.use({
  trace: "off", // Never capture real auth tokens or message content in a trace archive.
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${sample}`] }
});

test("real family loop: sender review, saved notes, Hindi reply, topics and deletion", async ({ page, context }) => {
  test.setTimeout(720_000);
  page.setDefaultTimeout(30_000);
  const evidence = path.resolve("../docs/verification/chat-redesign");
  mkdirSync(evidence, { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  if (process.env.BAATCHEET_TEST_DIAGNOSTICS === "1") {
    page.on("response", response => {
      const url = new URL(response.url());
      if (url.pathname.startsWith("/api/")) console.log("API", response.status(), url.pathname);
    });
    page.on("requestfailed", request => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/")) console.log("API request failed", url.pathname, request.failure()?.errorText);
    });
  }
  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const publicKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  expect(Boolean(url && secret && publicKey && existsSync(sample)), "Configure real Supabase and the phase-one synthetic audio fixture. No mock fallback.").toBe(true);
  expect(process.env.BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS, "Use an isolated test project and explicitly allow synthetic test accounts.").toBe("1");
  const admin = createClient(url!, secret!, { auth: { persistSession: false, autoRefreshToken: false } });
  let owner: string | null = null;
  try {
    const email = `baatcheet-browser-sample-${crypto.randomUUID()}@example.invalid`;
    const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
    expect(link.error, "Could not create a real synthetic test account.").toBeNull();
    owner = link.data.user?.id ?? null;
    if (!link.data.properties) throw new Error("The real sign-in link could not be generated.");
    const publicClient = createClient(url!, publicKey!, { auth: { persistSession: false } });
    const verified = await publicClient.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "email" });
    expect(verified.error, "Real test-session verification failed.").toBeNull();
    owner = verified.data.user!.id;
    // This is a real verified session for a synthetic test user, not a fabricated token.
    // Email delivery/OTP entry remains a separate human sign-in check.
    const storageKey = `sb-${new URL(url!).hostname.split(".")[0]}-auth-token`;
    await page.addInitScript(({ key, session }) => localStorage.setItem(key, JSON.stringify(session)), { key: storageKey, session: verified.data.session });
    await page.addInitScript(markSyntheticCapture);
    await context.grantPermissions(["microphone"]);
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Sign out of BaatCheet", exact: true })).toBeVisible();
    await page.screenshot({ path: path.join(evidence, "sender-after-sign-in.png"), fullPage: true });
    await page.getByRole("button", { name: "Add a family member", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Their name").fill("Sample grandmother");
    await dialog.getByLabel("What you call them").fill("Dadi");
    await dialog.getByRole("button", { name: "Add to my people" }).click();
    await expect(dialog).not.toBeVisible({ timeout: 60_000 });
    const savedNotes = page.getByRole("region", { name: "Saved voice notes" });
    await expect(savedNotes.getByText("No saved notes for Sample grandmother yet.")).toBeVisible();
    await page.getByRole("checkbox", { name: /I agree to this recording/ }).check();
    await page.getByRole("button", { name: "Start recording", exact: true }).click();
    await expect(page.getByText("We’re listening.", { exact: true })).toBeVisible();
    // Capture enough of the explicitly synthetic WAV to exercise names, dates and negation.
    await expect(page.getByText(/10 \/ 30 seconds/)).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Stop recording", exact: true }).click();
    await page.getByRole("button", { name: "Translate & review" }).click();
    await expect(page.getByLabel("WHAT YOU SAID", { exact: false })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText("BACK IN ENGLISH · AI-GENERATED")).toBeVisible();
    const approve = page.getByRole("button", { name: "Approve & create Hindi audio" });
    await expect(approve).toBeVisible({ timeout: 90_000 });
    await expect(approve).toBeDisabled();
    await page.locator("#transcript").fill("Dadi, Ravi is not going tomorrow.");
    await expect(page.getByText(/Save your changes to get a fresh back-translation/)).toBeVisible();
    await page.getByRole("button", { name: "Save & translate again" }).click();
    await expect(page.getByText("Version 2", { exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText(/Save your changes to get a fresh back-translation/)).not.toBeVisible({ timeout: 90_000 });
    const undated = page.getByRole("button", { name: "Leave undated", exact: true });
    for (let i = 0; i < await undated.count(); i++) {
      await undated.nth(i).click();
      await expect(page.getByText("Intentionally left undated").nth(i)).toBeVisible();
    }
    await page.getByRole("checkbox", { name: /I’ve checked the back-translation/ }).check();
    await approve.click();
    await expect(page.getByText("Approved Hindi audio", { exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByLabel("Approved Hindi message")).toHaveAttribute("src", /^blob:/);

    // Label the genuinely processed synthetic fixture, without fabricating text,
    // review state, jobs or audio. Screenshots must identify sample material.
    const stored = await admin.from("voice_messages").select("id, payload").eq("owner_id", owner!).single();
    expect(stored.error).toBeNull();
    const labelled = await admin.from("voice_messages").update({ payload: { ...stored.data!.payload, is_seed: true } }).eq("id", stored.data!.id).eq("owner_id", owner!);
    expect(labelled.error).toBeNull();

    // A reload discards local React state: the saved note must come back from
    // the real authenticated list/detail endpoints, not an in-memory fixture.
    await page.reload();
    await page.locator(".person").filter({ hasText: "Sample grandmother" }).click();
    const savedNote = savedNotes.getByRole("button").filter({ hasText: "Dadi, Ravi is not going tomorrow." });
    await expect(savedNote).toBeVisible();
    await expect(savedNote).toContainText("Audio ready");
    await expect(savedNote).toContainText("Sample data");
    await expect(page.getByText("Approved Hindi audio", { exact: true })).not.toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await savedNotes.screenshot({ path: path.join(evidence, "mobile-saved-notes.png") });

    // The chat bubbles have actual private audio players in both directions,
    // not merely an action that reopens the review panel.
    await savedNotes.getByRole("button", { name: "Original", exact: true }).click();
    const bubbleOriginal = savedNotes.getByLabel("Original voice note", { exact: true });
    await expect(bubbleOriginal).toHaveAttribute("src", /^blob:/);
    await bubbleOriginal.evaluate((audio: HTMLAudioElement) => audio.play());
    await expect.poll(() => bubbleOriginal.evaluate((audio: HTMLAudioElement) => audio.currentTime)).toBeGreaterThan(0);
    await savedNotes.getByRole("button", { name: "AI translation", exact: true }).click();
    const bubbleTranslation = savedNotes.getByLabel("AI translation voice note", { exact: true });
    await expect(bubbleTranslation).toHaveAttribute("src", /^blob:/);
    await bubbleTranslation.evaluate((audio: HTMLAudioElement) => audio.play());
    await expect.poll(() => bubbleTranslation.evaluate((audio: HTMLAudioElement) => audio.currentTime)).toBeGreaterThan(0);
    await expect.poll(() => bubbleOriginal.evaluate((audio: HTMLAudioElement) => audio.paused)).toBe(true);
    await bubbleTranslation.evaluate((audio: HTMLAudioElement) => audio.pause());

    await savedNote.click();
    await expect(page.locator("#transcript")).toHaveValue("Dadi, Ravi is not going tomorrow.");
    await expect(page.locator("#translation")).not.toHaveValue("");
    await expect(page.getByText("BACK IN ENGLISH · AI-GENERATED")).toBeVisible();
    const originalAudio = page.getByLabel("Original message audio");
    await expect(originalAudio).toHaveAttribute("src", /^blob:/);
    await originalAudio.evaluate((audio: HTMLAudioElement) => audio.play());
    await expect.poll(() => originalAudio.evaluate((audio: HTMLAudioElement) => audio.currentTime)).toBeGreaterThan(0);
    await originalAudio.evaluate((audio: HTMLAudioElement) => audio.pause());
    const approvedAudio = page.getByLabel("Approved Hindi message");
    await expect(approvedAudio).toHaveAttribute("src", /^blob:/);
    await approvedAudio.evaluate((audio: HTMLAudioElement) => audio.play());
    await expect.poll(() => approvedAudio.evaluate((audio: HTMLAudioElement) => audio.currentTime)).toBeGreaterThan(0);
    await approvedAudio.evaluate((audio: HTMLAudioElement) => audio.pause());
    await expect(savedNote).toHaveAttribute("aria-current", "true");

    // Opening history must not silently overwrite an unsaved text correction.
    await page.locator("#transcript").fill("Unsaved sample correction");
    await savedNote.click();
    const warning = page.getByRole("dialog", { name: "Open this saved note?" });
    await expect(warning).toBeVisible();
    await warning.getByRole("button", { name: "Keep working" }).click();
    await expect(page.locator("#transcript")).toHaveValue("Unsaved sample correction");
    await savedNote.click();
    await warning.getByRole("button", { name: "Open saved note", exact: true }).click();
    await expect(page.locator("#transcript")).toHaveValue("Dadi, Ravi is not going tomorrow.");
    await expect(approvedAudio).toHaveAttribute("src", /^blob:/);
    await page.screenshot({ path: path.join(evidence, "mobile-reopened-note.png"), fullPage: true });

    // Resizing keeps the same opened message; there is a single history list.
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(savedNotes).toHaveCount(1);
    await expect(savedNote).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#transcript")).toHaveValue("Dadi, Ravi is not going tomorrow.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // The explicit presentation switch must preserve the selected chat and
    // opened revision just as a physical viewport resize does.
    await page.getByRole("button", { name: "Mobile", exact: true }).click();
    await expect(page.locator(".chat-contact")).toContainText("Sample grandmother");
    await expect(page.locator("#transcript")).toHaveValue("Dadi, Ravi is not going tomorrow.");
    await expect(savedNote).toHaveAttribute("aria-current", "true");
    await page.getByRole("button", { name: "Desktop", exact: true }).click();
    await expect(page.locator(".chat-contact")).toContainText("Sample grandmother");
    await expect(page.locator("#transcript")).toHaveValue("Dadi, Ravi is not going tomorrow.");
    // Capture the fixed sidebar at the top of the page, rather than at the
    // scroll offset left by opening a note on mobile.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(evidence, "desktop-reopened-note.png"), fullPage: true });

    // An unsubmitted microphone capture also needs explicit discard consent.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "New voice note", exact: true }).click();
    await page.getByRole("checkbox", { name: /I agree to this recording/ }).check();
    await page.getByRole("button", { name: "Start recording", exact: true }).click();
    await expect(page.getByText(/01 \/ 30 seconds/)).toBeVisible();
    await page.getByRole("button", { name: "Stop recording", exact: true }).click();
    await savedNote.click();
    await expect(warning).toContainText("Your new recording hasn’t been submitted");
    await warning.getByRole("button", { name: "Keep working" }).click();
    await expect(page.getByLabel("Your original recording", { exact: true })).toHaveAttribute("src", /^blob:/);
    await savedNote.click();
    await warning.getByRole("button", { name: "Open saved note", exact: true }).click();
    await expect(page.getByText("Approved Hindi audio", { exact: true })).toBeVisible();

    // Exercise a real browser offline failure and recover without mock responses.
    await context.setOffline(true);
    await savedNotes.getByRole("button", { name: "Refresh saved notes" }).click();
    await expect(savedNotes.getByRole("alert")).toContainText("We couldn’t load your saved notes");
    await context.setOffline(false);
    await savedNotes.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(savedNote).toBeVisible();
    await expect(savedNote).toHaveAttribute("aria-current", "true");

    // Complete the family loop through the real no-login Hindi card.
    const familyEvidence = path.resolve("../docs/verification/chat-redesign");
    mkdirSync(familyEvidence, { recursive: true });
    await page.getByLabel("Your name on the card").fill("Sample grandchild");
    const sharingResponse = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/cards') && response.request().method() === 'POST');
    await page.getByRole("button", { name: "Create private link", exact: true }).click();
    const shared = await sharingResponse;
    const shareErrorCode = shared.ok() ? null : (await shared.json().catch(() => null))?.error?.code || 'UNSTRUCTURED_ERROR';
    expect({ status: shared.status(), error: shareErrorCode }, 'Private card creation must return a successful real API response.').toEqual({ status: 201, error: null });
    const privateLinkInput = page.getByLabel("Private link", { exact: true });
    await expect(privateLinkInput).toBeVisible({ timeout: 60_000 });
    const privateLink = await privateLinkInput.inputValue();
    expect(privateLink.includes('/card#')).toBe(true);
    const recipientBrowser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${path.resolve('../.local/phase1/hindi.wav')}`] });
    try {
      const recipientContext = await recipientBrowser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
      await recipientContext.addInitScript(markSyntheticCapture);
      const recipient = await recipientContext.newPage();
      if (process.env.BAATCHEET_TEST_DIAGNOSTICS === '1') recipient.on('response', response => {
        const endpoint = new URL(response.url()).pathname;
        if (endpoint.startsWith('/api/')) console.log('Recipient API', response.status(), endpoint);
      });
      // Navigate without logging a raw capability in a failed goto/trace.
      await recipient.goto(`${new URL(privateLink).origin}/card`);
      await recipient.evaluate(capability => { location.hash = capability; }, privateLink.split('#')[1]);
      await expect(recipient.getByRole('button', { name: 'सुनें', exact: true })).toBeVisible({ timeout: 60_000 });
      await expect(recipient).toHaveURL(/\/card$/);
      expect(await recipient.evaluate(() => Boolean(sessionStorage.getItem('baatcheet.cardToken')) && !Object.keys(localStorage).some(k => k.startsWith('baatcheet.card')))).toBe(true);
      await recipient.reload();
      await expect(recipient.getByRole('button', { name: 'सुनें', exact: true })).toBeVisible({ timeout: 60_000 });
      await recipient.screenshot({ path: path.join(familyEvidence, 'recipient-ready.png'), fullPage: true });
      const blockedStorage = await recipientContext.newPage();
      await blockedStorage.addInitScript(() => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) { if (key === 'baatcheet.cardToken') throw new DOMException('Injected storage denial', 'SecurityError'); original.call(this, key, value); };
      });
      await blockedStorage.goto(`${new URL(privateLink).origin}/card`);
      await blockedStorage.evaluate(capability => { location.hash = capability; }, privateLink.split('#')[1]);
      await expect(blockedStorage.getByRole('button', { name: 'सुनें', exact: true })).toBeVisible({ timeout: 60_000 });
      expect(await blockedStorage.evaluate(() => location.hash.length > 1)).toBe(true);
      await expect(blockedStorage.getByText('इस ब्राउज़र में लिंक सहेजा नहीं जा सकता।', { exact: false })).toBeVisible();
      await blockedStorage.close();
      await recipient.getByRole('button', { name: 'सुनें', exact: true }).click();
      await expect(recipient.getByRole('button', { name: 'जवाब दें', exact: true })).toBeVisible({ timeout: 90_000 });
      await recipient.getByRole('checkbox').check();
      // Explicit permission-error injection tests the denied-microphone UI.
      // The actual reply below still uses real MediaRecorder and the Hindi fixture.
      await recipient.evaluate(() => {
        const media = navigator.mediaDevices; const original = media.getUserMedia.bind(media);
        Object.defineProperty(window, '__restoreBaatCheetMic', { configurable: true, value: () => { media.getUserMedia = original; } });
        media.getUserMedia = async () => { throw new DOMException('Injected microphone denial', 'NotAllowedError'); };
      });
      await recipient.getByRole('button', { name: 'जवाब दें', exact: true }).click();
      await expect(recipient.locator('.recipient-card').getByRole('alert')).toContainText('माइक्रोफ़ोन की अनुमति', { timeout: 30_000 });
      await recipient.getByRole('button', { name: 'वापस / दोबारा कोशिश', exact: true }).click();
      await recipient.evaluate(() => {
        const scope = window as unknown as { __restoreBaatCheetMic?: () => void };
        scope.__restoreBaatCheetMic?.(); delete scope.__restoreBaatCheetMic;
      });
      await recipient.getByRole('button', { name: 'जवाब दें', exact: true }).click();
      await expect(recipient.getByRole('timer')).toContainText('8 / 30', { timeout: 30_000 });
      await recipient.getByRole('button', { name: 'रोकें', exact: true }).click();
      await expect(recipient.getByRole('button', { name: 'भेजें', exact: true })).toBeVisible();
      await recipient.screenshot({ path: path.join(familyEvidence, 'recipient-reply-review.png'), fullPage: true });
      await recipient.getByRole('button', { name: 'भेजें', exact: true }).click();
      await expect(recipient.getByRole('heading', { name: 'जवाब भेज दिया।', exact: true })).toBeVisible({ timeout: 60_000 });
      await expect.poll(async () => {
        await savedNotes.getByRole('button', { name: 'Refresh saved notes' }).click();
        return page.locator('.topic-card').count();
      }, { timeout: 180_000, intervals: [5000] }).toBeGreaterThan(0);
      await savedNotes.getByRole('button', { name: 'Refresh saved notes' }).click();
      const replyNote = savedNotes.locator('.saved-note').filter({ hasText: 'Reply · Hindi → English' }).first();
      await expect(replyNote).toBeVisible({ timeout: 30_000 });
      await replyNote.click();
      await expect(page.getByText('IN ENGLISH FOR YOU', { exact: false })).toBeVisible();
      await expect(page.locator('#translation')).not.toHaveValue('');
      await expect(page.getByRole('button', { name: 'Approve & create Hindi audio' })).toHaveCount(0);
      await page.getByRole('button', { name:'Show Family Thread', exact:true }).click();
      const topicId = await page.locator('.topic-card').first().getAttribute('data-topic-id');
      expect(topicId).toBeTruthy();
      const topic = page.locator(`.topic-card[data-topic-id="${topicId}"]`);
      await expect(topic.locator('blockquote')).toBeVisible();
      await expect(topic.getByText('AI-generated translation', { exact: true })).toBeVisible();
      await topic.getByRole('button', { name: 'Source audio', exact: true }).click();
      await expect(topic.locator('audio')).toHaveAttribute('src', /^blob:/);
      await topic.getByRole('button', { name: 'Keep open', exact: true }).click();
      await expect(topic.getByRole('button', { name: 'Followed up', exact: true })).toBeVisible();
      await topic.getByRole('button', { name: 'Followed up', exact: true }).click();
      await expect(topic.getByRole('button', { name: 'Reopen', exact: true })).toBeVisible();
      await topic.getByRole('button', { name: 'Reopen', exact: true }).click();
      await expect(topic.getByRole('button', { name: 'Followed up', exact: true })).toBeVisible();
      await topic.getByRole('button', { name: 'Edit', exact: true }).click();
      const topicDialog = page.getByRole('dialog', { name: 'Edit family topic' });
      await topicDialog.getByLabel('Suggested question').fill('How did your appointment go?');
      await topicDialog.getByRole('button', { name: 'Save topic', exact: true }).click();
      await expect(topicDialog).not.toBeVisible({ timeout: 60_000 });
      await expect(topic).toContainText('How did your appointment go?');
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(familyEvidence, 'sender-reply-and-thread.png'), fullPage: true });
      await page.getByRole('button', { name: 'Before calling Sample grandmother', exact: true }).click();
      const callDialog = page.getByRole('dialog', { name: 'Before calling', exact: true });
      await expect(callDialog).toContainText('How did your appointment go?');
      await callDialog.getByLabel('Phone number (optional)').fill('+919999999999');
      await callDialog.getByRole('button', { name: 'Save phone number', exact: true }).click();
      await expect(callDialog.getByRole('link', { name: 'Call Sample grandmother', exact: true })).toHaveAttribute('href', 'tel:+919999999999');
      await callDialog.screenshot({ path: path.join(familyEvidence, 'call-preparation.png') });
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name:'Back to conversation', exact:true }).click();
      await savedNote.click();
      await page.getByRole('button', { name: 'Revoke link', exact: true }).click();
      await expect(page.getByText('Link revoked.', { exact: true })).toBeVisible({ timeout: 60_000 });
      await recipient.reload();
      await expect(recipient.getByRole('heading', { name: 'यह लिंक उपलब्ध नहीं है।', exact: true })).toBeVisible({ timeout: 60_000 });
      expect(await recipient.evaluate(() => !sessionStorage.getItem('baatcheet.cardToken'))).toBe(true);
      await recipient.screenshot({ path: path.join(familyEvidence, 'recipient-revoked.png'), fullPage: true });
      await page.getByRole('button', { name: 'Delete message', exact: true }).click();
      await page.getByRole('button', { name: 'Confirm deletion', exact: true }).click();
      await expect(page.getByText('Message and associated replies/audio deleted.', { exact: true })).toBeVisible({ timeout: 90_000 });
      await expect(savedNotes.getByText('No saved notes for Sample grandmother yet.')).toBeVisible();
    } finally {
      await recipientBrowser.close();
    }
  } finally {
    if (owner) await cleanupSyntheticUser(admin, owner);
  }
});

// Evidence annotation only: every full-page capture identifies the synthetic
// account/audio, including empty-state screenshots before any seeded note exists.
function markSyntheticCapture() {
  document.addEventListener('DOMContentLoaded', () => {
    const label = document.createElement('div');
    label.textContent = 'Sample data · synthetic test account and speech';
    label.style.cssText = 'position:fixed;top:3px;left:50%;transform:translateX(-50%);z-index:99999;pointer-events:none;max-width:95vw;padding:3px 8px;border-radius:5px;background:#fff3ca;color:#604c18;font:10px Arial,sans-serif;text-align:center;';
    document.body.append(label);
  }, { once: true });
}

async function cleanupSyntheticUser(admin: SupabaseClient, owner: string) {
  const errors: string[] = [];
  const assets = await admin.from("audio_assets").select("path").eq("owner_id", owner);
  if (assets.error) errors.push("Could not list synthetic audio assets.");
  if (assets.data?.length) {
    const removed = await admin.storage.from("family-audio").remove(assets.data.map(row => row.path));
    if (removed.error) errors.push("Could not remove synthetic audio objects.");
  }
  const cardIds = await admin.from('voice_cards').select('id').eq('owner_id', owner);
  if (cardIds.data?.length) {
    const cleaned = await admin.from('idempotency_records').delete().in('owner_id', cardIds.data.map(c => c.id));
    if (cleaned.error) errors.push('Could not remove synthetic card retry records.');
  }
  for (const table of ["processing_jobs", "voice_messages", "family_members", "idempotency_records"]) {
    const removed = await admin.from(table).delete().eq("owner_id", owner);
    if (removed.error) errors.push(`Could not remove synthetic rows from ${table}.`);
  }
  const removed = await admin.auth.admin.deleteUser(owner);
  if (removed.error) errors.push("Could not remove synthetic auth user.");
  expect(errors, "Synthetic test cleanup must succeed.").toEqual([]);
}
