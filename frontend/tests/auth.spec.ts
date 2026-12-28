import { test, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { existsSync } from 'node:fs';

for (const file of ['../.env', '.env.local']) if (existsSync(file)) process.loadEnvFile(file);
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test('email-request contract stub: return to current app and explain link or code', async ({ page }) => {
  let returnTo = '';
  // Explicit request-contract stub: no real email is sent by this test.
  await page.route('**/auth/v1/otp**', async route => {
    returnTo = new URL(route.request().url()).searchParams.get('redirect_to') || '';
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.goto('/');
  const origin = new URL(page.url()).origin;
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('tab', { name:'Email link', exact:true }).click();
  await dialog.getByLabel('Email address', { exact: true }).fill('baatcheet-email-contract@example.invalid');
  await dialog.getByRole('button', { name: 'Send sign-in email', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('confirmation button');
  expect(returnTo === `${origin}/`).toBe(true);
  await expect(dialog.getByLabel('Email verification code', { exact: true })).toBeVisible();
});

test('real synthetic session callback: email landing signs in and removes credentials from URL', async ({ page, context }) => {
  test.setTimeout(120_000);
  expect(process.env.BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS === '1').toBe(true);
  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const publishable = process.env.SUPABASE_PUBLISHABLE_KEY;
  expect(Boolean(url && secret && publishable)).toBe(true);
  const admin = createClient(url!, secret!, { auth: { persistSession: false, autoRefreshToken: false } });
  let owner: string | null = null;
  try {
    const generated = await admin.auth.admin.generateLink({ type: 'magiclink', email: `baatcheet-auth-callback-${crypto.randomUUID()}@example.invalid` });
    expect(generated.error).toBeNull();
    owner = generated.data.user?.id || null;
    const client = createClient(url!, publishable!, { auth: { persistSession: false, autoRefreshToken: false } });
    const verified = await client.auth.verifyOtp({ token_hash: generated.data.properties!.hashed_token, type: 'email' });
    expect(verified.error).toBeNull();
    const session = verified.data.session!;
    // Reproduce the fragment delivered AFTER a successful email verification.
    // Credentials stay in memory/browser arguments; never log them or navigate
    // using a literal secret URL. This does not test delivery of a real email.
    await context.addInitScript(values => {
      if (sessionStorage.getItem('baatcheet.authCallbackFixture')) return;
      sessionStorage.setItem('baatcheet.authCallbackFixture', 'initialized');
      const fragment = new URLSearchParams({ access_token: values.access, refresh_token: values.refresh,
        expires_in: String(values.expires), token_type: 'bearer', type: 'magiclink' });
      history.replaceState(null, '', `/#${fragment}`);
    }, { access: session.access_token, refresh: session.refresh_token, expires: session.expires_in });
    const familyLoaded = page.waitForResponse(response => new URL(response.url()).pathname === '/api/family' && response.status() === 200);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible({ timeout: 60_000 });
    await familyLoaded;
    expect(await page.evaluate(() => !location.hash.includes('access_token') && !location.hash.includes('refresh_token'))).toBe(true);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible({ timeout: 60_000 });
  } finally {
    if (owner) { const result = await admin.auth.admin.deleteUser(owner); expect(result.error).toBeNull(); }
  }
});
