// Single-container production entry point: one public Next.js port, an internal
// API and a durable PostgreSQL worker. No credentials are written to disk.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const healthOrigin = 'http://127.0.0.1:9001';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

if (process.argv[2] === 'health') {
  try {
    const response = await fetch(`${healthOrigin}/health`, { signal: AbortSignal.timeout(5000) });
    process.exitCode = response.ok && (await response.json()).status === 'ok' ? 0 : 1;
  } catch { process.exitCode = 1; }
} else if (process.argv[2]) {
  console.error('Use the production entry point with no argument, or health.');
  process.exitCode = 1;
} else {
  await serve();
}

async function serve() {
  const windows = process.platform === 'win32';
  const port = Number(process.env.PORT || '3000');
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || [8000, 9001].includes(port)) {
    console.error('PORT must be between 1024 and 65535, excluding internal ports 8000 and 9001.'); process.exitCode = 1; return;
  }
  const required = ['SARVAM_API_KEY', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'DATABASE_URL'];
  const missing = required.filter(key => !process.env[key]?.trim());
  if (missing.length) {
    console.error(`Missing runtime environment variables: ${missing.join(', ')}.`); process.exitCode = 1; return;
  }
  const publicUrl = process.env.FRONTEND_ORIGIN || process.env.RENDER_EXTERNAL_URL;
  let origin;
  try {
    const parsed = new URL(publicUrl);
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname))) throw new Error();
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') throw new Error();
    origin = parsed.origin;
  } catch {
    console.error('Set FRONTEND_ORIGIN to the public HTTPS origin, or provide RENDER_EXTERNAL_URL.'); process.exitCode = 1; return;
  }
  const python = windows ? path.join(root, '.venv/Scripts/python.exe')
    : fs.existsSync('/opt/venv/bin/python') ? '/opt/venv/bin/python' : path.join(root, '.venv/bin/python');
  const next = path.join(root, 'frontend/node_modules/next/dist/bin/next');
  if (!fs.existsSync(python) || !fs.existsSync(next) || !fs.existsSync(path.join(root, 'frontend/.next/BUILD_ID'))) {
    console.error('The production Python environment or frontend build is missing. Build the Docker image first.'); process.exitCode = 1; return;
  }

  const env = { ...process.env, FRONTEND_ORIGIN: origin, CORS_ORIGINS: origin, BACKEND_URL: 'http://127.0.0.1:8000', PYTHONUNBUFFERED: '1' };
  const definitions = [
    { name: 'api', executable: python, args: ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000', '--no-access-log'], cwd: path.join(root, 'backend') },
    { name: 'worker', executable: python, args: ['-m', 'app.worker'], cwd: path.join(root, 'backend') },
    { name: 'frontend', executable: process.execPath, args: [next, 'start', '--hostname', '0.0.0.0', '--port', String(port)], cwd: path.join(root, 'frontend') },
  ];
  const children = new Map();
  const timers = new Set();
  let stopping = false;
  let ready = false;
  let probing = false;
  let failedProbes = 0;
  const startupDeadline = Date.now() + 180_000;
  let hasBeenReady = false;
  let lastReadinessFailure = '';
  let monitor;

  const health = http.createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== '/health') { response.writeHead(404).end(); return; }
    const alive = definitions.every(({name}) => {
      const child = children.get(name);
      return child && child.pid && child.exitCode === null && !child.killed;
    });
    const healthy = !stopping && ready && alive;
    response.writeHead(healthy ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ status: healthy ? 'ok' : 'starting' }));
  });
  health.on('error', () => { console.error('Internal health listener failed.'); void stop(1); });

  function launch(definition, failures = 0) {
    if (stopping) return;
    const started = Date.now();
    const child = spawn(definition.executable, definition.args, { cwd: definition.cwd, env, windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'] });
    children.set(definition.name, child);
    child.on('error', () => { console.error(`${definition.name}: could not launch.`); });
    child.once('close', code => {
      if (children.get(definition.name) === child) children.delete(definition.name);
      ready = false;
      if (stopping) return;
      const attempts = Date.now() - started >= 300_000 ? 0 : failures;
      console.error(`${definition.name}: exited (${code ?? 'unavailable'}).`);
      if (attempts >= 3) { console.error('A service repeatedly failed; exiting for platform recovery.'); void stop(1); return; }
      const timer = setTimeout(() => { timers.delete(timer); launch(definition, attempts + 1); }, Math.min(1000 * 2 ** attempts, 8000));
      timers.add(timer);
    });
  }

  async function checkReadiness() {
    if (stopping || probing) return;
    probing = true;
    const state = { phase: hasBeenReady ? 'running' : 'startup', frontend_ok: false, api_ok: false, api_configured: false,
      children_alive: definitions.every(({name}) => { const child = children.get(name); return Boolean(child?.pid && child.exitCode === null && !child.killed); }) };
    try {
      await Promise.allSettled([
        (async () => {
          const response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(15_000) });
          await response.arrayBuffer();
          state.frontend_ok = response.ok;
        })(),
        (async () => {
          const response = await fetch('http://127.0.0.1:8000/api/health', { signal: AbortSignal.timeout(15_000) });
          const document = await response.json();
          state.api_ok = response.ok && document.status === 'ok';
          state.api_configured = document.configured === true;
        })(),
      ]);
      state.children_alive = definitions.every(({name}) => { const child = children.get(name); return Boolean(child?.pid && child.exitCode === null && !child.killed); });
      ready = state.frontend_ok && state.api_ok && state.api_configured && state.children_alive;
      if (ready) {
        if (!hasBeenReady) console.log('All BaatCheet services are ready.');
        hasBeenReady = true; failedProbes = 0; lastReadinessFailure = '';
      } else {
        const summary = JSON.stringify(state);
        if (summary !== lastReadinessFailure) { console.error(`Readiness check: ${summary}`); lastReadinessFailure = summary; }
        if (hasBeenReady) failedProbes++;
      }
    } catch { ready = false; if (hasBeenReady) failedProbes++; }
    finally { probing = false; }
    const startupExpired = !hasBeenReady && Date.now() >= startupDeadline;
    if ((startupExpired || failedProbes >= 6) && !stopping) { console.error('Services remained unready; exiting for platform recovery.'); void stop(1); }
  }

  async function stop(code) {
    if (stopping) return;
    stopping = true; ready = false;
    clearInterval(monitor); timers.forEach(clearTimeout); health.close();
    console.log('Stopping BaatCheet services.');
    const active = [...children.values()].filter(child => child.pid && child.exitCode === null);
    for (const child of active) child.kill('SIGTERM');
    const deadline = Date.now() + 45_000;
    while (active.some(child => child.exitCode === null && child.signalCode === null) && Date.now() < deadline) await delay(100);
    for (const child of active) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    process.exit(code);
  }

  process.on('SIGTERM', () => { void stop(0); });
  process.on('SIGINT', () => { void stop(0); });
  process.on('uncaughtException', () => { console.error('The service supervisor failed.'); void stop(1); });
  process.on('unhandledRejection', () => { console.error('The service supervisor encountered an unexpected failure.'); void stop(1); });
  health.listen(9001, '127.0.0.1');
  definitions.forEach(definition => launch(definition));
  monitor = setInterval(() => { void checkReadiness(); }, 10_000);
  void checkReadiness();
  console.log('BaatCheet supervisor started; waiting for all services.');
}
