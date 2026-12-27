# Persistent local preview verification

The reported confirmation page showed `ERR_CONNECTION_REFUSED`. No listener was present on ports 3000, 3100 or 8000 when inspected. The previous preview processes had stopped; a correct return URL alone could not make the page reachable.

## Implemented fix

- `Start-BaatCheet.cmd` starts a local Node supervisor using Windows WMI process creation, with hidden windows and no installed service or scheduled task.
- The supervisor starts the frontend, API and worker independently of the temporary chat terminal.
- The frontend listens on IPv4 loopback; an IPv6-loopback proxy supports browsers resolving `localhost` to `::1`.
- Repeated startup reuses the active supervisor and worker.
- `Stop-BaatCheet.cmd` sends an instance-scoped stop request; only child processes started by the supervisor are targeted.
- Status and logs live under the ignored `.local/runtime/` directory. The launcher does not store email tokens or change authentication settings.

## Actual checks

| Check | Result |
| --- | --- |
| `node --check scripts/local-app.mjs` | Passed |
| `http://localhost:3000/` | HTTP 200 |
| `http://127.0.0.1:3000/` | HTTP 200 |
| `http://[::1]:3000/` | HTTP 200 |
| API `/api/health` | `status: ok`, `configured: true` |
| Supervisor parent after the starter exited | `WmiPrvSE.exe`, independent of the chat terminal |
| Repeated startup | Same supervisor instance and same worker PID |
| `node scripts/local-app.mjs status` | Running |
| Auth and interface browser tests | **4 passed in 22.4 seconds** |

Readiness checks were performed from the Windows host network, where the user's browser runs. A restricted agent sandbox cannot necessarily reach those host-loopback listeners; normal Windows launch/status commands use the host network.

The browser callback check used a real temporary synthetic Supabase session, verified authenticated family loading and session persistence, and confirmed sign-in credentials were removed from the address bar. It sent no real email and did not use the user's confirmation link. The email-request contract test was explicitly stubbed. No stop/restart test was performed while the user was actively using the app.

Windows restart ends these local processes; run the starter again afterward. See [local preview instructions](../local-preview.md). The canonical local URL is now `http://localhost:3000`; the earlier port-3100 preview was a temporary testing instance.
