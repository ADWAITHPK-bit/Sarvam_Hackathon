# Deploy the complete BaatCheet app

The deployment package runs the Next.js website, FastAPI API, processing worker and FFmpeg in one Docker web service. Supabase remains the hosted authentication, database and private audio-storage service, and Sarvam remains the language provider. A frontend-only deployment does not run the recording/translation/reply pipeline.

**Deployment status (28 December 2026):** [BaatCheet is live](https://baatcheet-qeu0.onrender.com/) on Render Free. The first rollout of `c4632f2` completed successfully. Public HTTPS website, API health and supervisor health returned 200; anonymous family access returned 401. See [the public verification report](verification/public-deployment.md) for feature checks and remaining limits.

## Free hosting choice

The requested deployment uses **one Render Free Docker web service**, with no paid Render service, database or persistent disk. Supabase remains the existing external data service. Free hosting does not remove any existing Sarvam or Supabase usage conditions.

Render supports Docker web services and provides a public HTTPS `onrender.com` address. The public process must bind to `0.0.0.0` and the service's `PORT`; the internal API and worker do not need public ports. See [Render web services](https://render.com/docs/web-services) and [Docker support](https://render.com/docs/docker).

The Blueprint explicitly selects `plan: free` and one instance. Render Free currently provides 512 MB of RAM; the combined Node/Python/FFmpeg workload still needs a cloud memory check. Do not change the compute selection to a paid plan. See [current compute IDs](https://render.com/docs/compute-plans) and [pricing](https://render.com/pricing).

All implemented features run while the container is awake. A Free web service sleeps after fifteen minutes without inbound traffic and can take a minute or longer to wake on the next visit. Its cohosted worker also stops, so queued replies, audio generation or deletion can pause until the site wakes. Free services may restart and share a monthly 750-instance-hour allowance. This app stores durable records/audio in Supabase, not the container filesystem. Continuous processing during idle sleep is not provided by this free deployment. See [free service limits](https://render.com/docs/free).

Free bandwidth and build allowances also apply. Render can suspend services or builds when free usage is exhausted; supplementary usage can be billed if a payment method is configured. Keep the service on Free and review account usage settings to maintain the requested no-paid-hosting setup.

## Review and create the service

1. Push the reviewed Dockerfile, `render.yaml`, production supervisor and same-origin API changes to the intended repository branch.
2. [Sign in to or create a Render account](https://dashboard.render.com/), then [review the BaatCheet deployment](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2FADWAITHPK-bit%2FSarvam_Hackathon). The shortcut imports the repository's Blueprint; it is not an already-deployed app link.
3. Connect repository access, review the selected branch/region, confirm **Free** compute and one instance, and enter the environment values below in Render’s private configuration. Do not add a paid Render database or disk.
4. Create the service, wait for the Docker build and rollout, and copy its actual HTTPS URL. Do not assume the service name guarantees a particular hostname.
5. Configure Supabase's redirect URLs for that actual URL, then complete the public checks below.

The shortcut format and repository parameter are documented in [Deploy to Render](https://render.com/docs/deploy-to-render). It works only after the deployment files are available in the selected remote branch.

## Environment configuration

Use the existing project's intended Supabase and Sarvam credentials. Do not paste secrets into this README, GitHub, a browser URL or a public chat message.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public Supabase project URL, available during the frontend build. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public browser key, available during the frontend build. |
| `SUPABASE_URL` | The same Supabase project URL for the server. |
| `SUPABASE_PUBLISHABLE_KEY` | Public key used by server authentication checks. |
| `SUPABASE_SECRET_KEY` | Server-only Supabase service credential. |
| `DATABASE_URL` | Server-only PostgreSQL connection URL for the intended Supabase project. |
| `SARVAM_API_KEY` | Server-only Sarvam credential for real processing. |

Only the two `NEXT_PUBLIC_SUPABASE_*` values are frontend build arguments. Rebuild after changing them. Server credentials must remain runtime environment values and must not be referenced by Docker build instructions. Render makes configured environment values available as build arguments and at runtime; [its Docker guidance](https://render.com/docs/docker#environment-variable-translation) explains why sensitive build arguments must not be used.

The browser uses the website's own `/api/*` origin. The Next.js server proxies those requests to FastAPI at the internal address `127.0.0.1:8000`. This avoids a deployed browser attempting to reach the user's `localhost:8000`. The production supervisor derives `FRONTEND_ORIGIN` from Render's `RENDER_EXTERNAL_URL`, so generated card links point to the actual cloud service. A custom domain requires setting `FRONTEND_ORIGIN` to that verified HTTPS origin. See [Render's default environment variables](https://render.com/docs/environment-variables).

## Supabase and email links

The intended database must have the repository migrations applied and the private `family-audio` bucket configured. The configured development project already had the earlier sender/card/topic migrations; a new project needs setup from [the sender guide](sender-setup.md).

After the cloud URL exists, open **Supabase Dashboard → Authentication → URL Configuration**. Set the Site URL to the actual HTTPS application origin and add its exact sender callback URL, such as `https://YOUR-ACTUAL-HOST/`, to Redirect URLs. Keep localhost entries only if local development is still needed. The app requests a callback to its current origin, but that origin must be allowed by Supabase. See [Supabase redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls).

Test with a fresh sign-in email after changing the configuration. The existing email template decides whether it contains a magic link or a numeric code; BaatCheet does not supply a fixed test OTP. See [passwordless email methods](https://supabase.com/docs/guides/auth/auth-email-passwordless). Do not share the token-bearing URL from a confirmation email.

## Container and Blueprint behavior

`scripts/production-app.mjs` supervises the public Next.js process, internal API and worker. Its internal health command checks process liveness and frontend/API readiness. Sustained probe failure or bounded restart exhaustion terminates the container so the hosting platform can restart it. The Render HTTP health path is `/healthz`, which forwards to the supervisor’s internal health listener. A passing process/readiness check is not a full language-pipeline test. `node scripts/production-app.mjs health` performs the container health check.

The Blueprint uses `type: web`, `runtime: docker`, repository-root Docker context, one instance and environment fields marked `sync: false` for values entered in the dashboard. `dockerCommand` is unnecessary when the Dockerfile's `CMD` starts the supervisor. `autoDeployTrigger: off` keeps deployments explicit; choose `commit` or `checksPass` only when that behavior is intended. Current field definitions and plan IDs are in [Render's Blueprint reference](https://render.com/docs/blueprint-spec).

No persistent Render disk is needed for normal message data: durable records/audio are in Supabase, fixed instructions are built into the image, and conversion files are temporary. Local runtime logs and temporary recordings must not be treated as permanent storage.

## Public verification before calling it deployed

- Open the actual HTTPS URL from a phone on mobile data, then from a desktop. Confirm the phone layout and secure microphone permission flow.
- Request a fresh email sign-in link and confirm it returns to the public app, with credentials removed from the address bar.
- Record a labelled sample, review the transcript/translation/back-translation, decide every date and approve audio. Verify original and AI playback.
- Open a recipient link in a separate no-login browser. Check its language/instructions, send a reply, and verify translated text/audio and grounded Family Thread topics on the sender.
- Revoke the card and check access is blocked. Delete the sample and verify durable cleanup completes.
- Check a worker failure/restart and confirm pending jobs can recover or be retried. Test the wake-up delay and queued-job behavior after the Free service has slept.

Record the actual public URL and results only after these checks pass. A successful Docker build, service landing page or local test result is not proof that cloud email, recording, language processing and replies all work.
