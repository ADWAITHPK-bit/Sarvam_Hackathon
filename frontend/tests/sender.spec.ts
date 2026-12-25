import { test, expect } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync } from "node:fs";
import path from "node:path";

for (const file of ["../.env", ".env.local"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
const sample = path.resolve("../.local/phase1/english.wav");
test.use({
  trace: "off", // Never capture real auth tokens or message content in a trace archive.
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${sample}`] }
});

test("real Supabase session and labelled synthetic audio: record, review, edit and approve", async ({ page, context }) => {
  test.setTimeout(240_000);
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
    await page.getByRole("button", { name: "Add a family member", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Their name").fill("Sample grandmother");
    await dialog.getByLabel("What you call them").fill("Dadi");
    await dialog.getByRole("button", { name: "Add to my people" }).click();
    await expect(dialog).not.toBeVisible();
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
