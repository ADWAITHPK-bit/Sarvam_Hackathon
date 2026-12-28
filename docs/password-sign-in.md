# Free password sign-in for testing

BaatCheet defaults to **Password** in the sign-in dialog. Supabase verifies the email/password and issues its normal authenticated session. Password login does not request an OTP or send a sign-in email, so repeated testing does not consume the authentication-email quota. Normal password-attempt rate limits still apply.

## Enter the app now

1. Open [the public HTTPS app](https://baatcheet-qeu0.onrender.com/) on your PC or phone. Local development remains available through `Start-BaatCheet.cmd` at `http://localhost:3000/`.
2. Choose **Sign in → Password**.
3. Open `.local/test-signin.json` locally and copy its email and password into the form. Keep this file private or save the login in your password manager.
4. Add a family member in this account's own family space and test the normal recording/review/reply features.

The local test account is separate from your original email-link account. Its family members and notes belong to its own user ID. The app applies the same ownership and authentication checks to both accounts.

## Set a password on your original account

After signing into that account once, open **Password settings** (the key icon at the bottom of the family list), enter a new password of at least twelve characters twice, and choose **Save password**. Future sign-ins can use Password. The password is sent directly to Supabase using the current user's authenticated session; the app does not store it in its database.

**Email link** remains available as an alternative. Email-limit errors now explain the limit, and email requests have a sixty-second UI resend cooldown. Switching to Password does not send another email. Existing unconfirmed real-email accounts still require confirmation; project-wide email verification is not disabled.

## Provision the local test login

The local administrator command is:

```powershell
.venv/Scripts/python.exe scripts/create-test-login.py
```

It uses the existing server credentials in `.env` to create one confirmed, dedicated testing user with a cryptographically random password. It verifies real password authentication, signs out only its temporary verification session, and writes credentials exclusively to the Git-ignored `.local/test-signin.json`. On Windows the file's inherited permissions are removed and access is granted to the current user; on other systems creation uses mode `0600`. Re-running verifies and reuses the same test login rather than resetting an existing real user's password.

This is a local administrative script, not an HTTP endpoint or a client-side bypass. The Supabase secret key and test credentials are never bundled into the website, committed, printed, or written to a public URL. The generic script can be committed; its generated credentials cannot.

This does not configure public email delivery or remove Supabase's built-in mailer limits. Public new-user onboarding and recovery still require suitable email delivery configuration.

Sources: [Supabase password sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithpassword), [authenticated password updates](https://supabase.com/docs/reference/javascript/auth-updateuser), [administering users](https://supabase.com/docs/reference/python/auth-admin-createuser), [authentication rate limits](https://supabase.com/docs/guides/auth/rate-limits).
