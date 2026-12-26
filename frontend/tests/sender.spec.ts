import { test, expect } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

for (const file of ["../.env", ".env.local"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
const sample = path.resolve("../.local/phase1/english.wav");
test.use({
  trace: "off", // Never capture real auth tokens or message content in a trace archive.
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${sample}`] }
});

test("real sender flow and mobile saved notes: reopen, protect edits and play approved audio", async ({ page, context }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(30_000);
  const evidence = path.resolve("../docs/verification/mobile-saved-notes");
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
    await context.grantPermissions(["microphone"]);
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Someone you love", exact: true }).click();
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
    const savedNote = savedNotes.getByRole("button").filter({ hasText: "Dadi, Ravi is not going tomorrow." });
    await expect(savedNote).toBeVisible();
    await expect(savedNote).toContainText("Audio ready");
    await expect(savedNote).toContainText("Sample data");
    await expect(page.getByText("Approved Hindi audio", { exact: true })).not.toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await savedNotes.screenshot({ path: path.join(evidence, "mobile-saved-notes.png") });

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
  } finally {
    if (owner) await cleanupSyntheticUser(admin, owner);
  }
});

async function cleanupSyntheticUser(admin: SupabaseClient, owner: string) {
  const errors: string[] = [];
  const assets = await admin.from("audio_assets").select("path").eq("owner_id", owner);
  if (assets.error) errors.push("Could not list synthetic audio assets.");
  if (assets.data?.length) {
    const removed = await admin.storage.from("family-audio").remove(assets.data.map(row => row.path));
    if (removed.error) errors.push("Could not remove synthetic audio objects.");
  }
  for (const table of ["voice_messages", "family_members", "idempotency_records"]) {
    const removed = await admin.from(table).delete().eq("owner_id", owner);
    if (removed.error) errors.push(`Could not remove synthetic rows from ${table}.`);
  }
  const removed = await admin.auth.admin.deleteUser(owner);
  if (removed.error) errors.push("Could not remove synthetic auth user.");
  expect(errors, "Synthetic test cleanup must succeed.").toEqual([]);
}
