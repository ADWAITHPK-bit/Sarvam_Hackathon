# Password sign-in verification

The production build and TypeScript checks passed. Eleven affected browser checks were verified across the initial run and targeted correction: authentication (2), password sign-in/settings and email-limit handling (2), family/language selection (1), interface (3), phone landscape (1), and same-origin access guards (2).

The real Supabase password test created a temporary confirmed synthetic user, rejected an incorrect password, signed in with the correct password, loaded the protected family API, retained the session after reload, changed the current user's password through the UI, signed out, and signed in with the changed password. It observed **zero OTP/email-link requests**. Its temporary user was deleted afterward.

The initial email-limit contract check found that a legacy error response without a recognized error code showed generic rate-limit text. The UI now recognizes the provider's email-limit message as well as its structured code. The final targeted authentication/password run passed **4 tests in 33.5 seconds**, including specific email-limit guidance, resend cooldown, and switching to Password without requesting another email. The other seven affected browser checks passed in the first run.

The local provisioning CLI also created and verified a separate real testing login without sending email. Its random credentials are stored only in Git-ignored `.local/test-signin.json`, restricted to the current Windows user. No credentials, sessions or actual login URLs are included in this evidence or browser traces. The provisioning CLI does not reset an existing real user's password or change project-wide verification settings.

The built-in mailer's email quota remains unchanged. Password sign-in avoids sending mail; public new-user email confirmation and email recovery still need suitable delivery configuration. This change does not establish real inbox delivery or a cloud deployment.

Run the final targeted checks with the normal local app running:

```powershell
$env:BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS='1'
$env:BAATCHEET_WEB_URL='http://localhost:3000'
npm.cmd run test:e2e -- password.spec.ts auth.spec.ts --workers=1
```

Run the command from `frontend/`; real development Supabase credentials are required. Email-limit and email-request tests are explicitly stubbed, while password/session/update tests use actual Supabase authentication and the protected app API.
