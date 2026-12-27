# Running the local BaatCheet app

Open **http://localhost:3000** on this computer.

## One-click start

Double-click [Start-BaatCheet.cmd](../Start-BaatCheet.cmd) in the project folder. It starts:

- The frontend on port 3000.
- The API on port 8000.
- The background recording/translation/deletion worker.

The launcher closes after reporting readiness. Its supervisor runs independently of temporary chat terminals, with hidden service windows. On Windows it uses a local WMI process creation call; it does not install a Windows service, scheduled task, or automatic login startup.

Both IPv4 and IPv6 localhost are supported. The IPv6 listener is a loopback-only proxy to the IPv4 frontend. Nothing is bound to the public/LAN interfaces by this launcher.

Starting it again reuses the existing healthy supervisor rather than creating a duplicate worker. Each service has up to three automatic restart attempts if it exits. Logs and process status are stored in the ignored `.local/runtime/` folder.

Command-line equivalents:

```powershell
node scripts/local-app.mjs start
node scripts/local-app.mjs status
node scripts/local-app.mjs stop
```

If a port is already occupied by an older development server, the starter leaves that process untouched. Close its terminal or stop that app before starting this launcher. Use the one-click launcher and manual terminal commands as separate startup methods.

Use [Stop-BaatCheet.cmd](../Stop-BaatCheet.cmd) to stop the services. It targets only live child processes started by this supervisor. It does not stop unrelated applications using the same ports. Stopping during processing can leave a job that needs a retry after restarting.

The app must be started again after restarting Windows. If you change frontend code, stop the app, run `npm.cmd run build` from `frontend/`, then start it again. A missing frontend build is built automatically at startup. The existing backend environment and database migrations are still required; see [sender setup](sender-setup.md).

## Email confirmation

If an email confirmation tab says **localhost refused to connect**, start the app and refresh that same tab. The address can contain sign-in credentials, so keep it private. If the link expired, open the app, request a fresh sign-in email, and use its newest confirmation button on this computer.

Opening `localhost` on a phone points to the phone, not this computer. This launcher provides a local preview, not a public deployment.
