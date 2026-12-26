# Local email sign-in redirect fix

The user received a Supabase confirmation email, but its return page was `http://localhost:3000`, where no frontend was listening. The preview was running on port 3100. This prevented the browser from reaching the app after verification.

## Changes

- Restored the local app on port 3000 while keeping the existing port-3100 preview available.
- Email requests explicitly set `emailRedirectTo` to the requesting app's origin.
- The sign-in dialog now explains both confirmation links and numeric codes instead of assuming every email contains a code.
- The dialog closes when a real session is established, and session-loading errors have a safe recovery message.

The Supabase project's remote settings/template were not changed. For port-3100-only use, add that origin to the project's allowed redirect URLs and configure the Site URL accordingly. Ordinary local testing can use `http://localhost:3000/`.

## Actual checks

- `http://localhost:3000/`: HTTP 200.
- Production frontend build and TypeScript: passed.
- `auth.spec.ts` plus `interface.spec.ts`: **4 passed in 25.4 seconds**.
- The request-contract test explicitly stubs the email request, verifies the current-origin return URL and checks link/code instructions. It sends no email and creates no authenticated session.
- The callback test uses a real, verified temporary synthetic Supabase session and reproduces the fragment received after email verification. It verifies signed-in UI, authenticated family loading, removal of credentials from the address bar and session persistence after reload. Temporary-account cleanup passed.
- No real user's email or confirmation token was used by the automated tests. Actual email delivery was reported by the user; their final human confirmation click remains separate from this automated callback check.

For a tab that previously failed to load, refresh that same tab after starting port 3000. If its link has expired, request a fresh sign-in email and open the most recent email link on this computer. A phone's `localhost` points to the phone, not the computer hosting this preview.

Sources: [Supabase passwordless email sign-in](https://supabase.com/docs/guides/auth/auth-email-passwordless), [Supabase redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls).
