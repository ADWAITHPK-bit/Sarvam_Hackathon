// Local-only Windows launcher. No scheduled task, service installation or login
// bypass: the processes run as the current user until stopped or Windows exits.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(import.meta.url);
const root = path.dirname(path.dirname(script));
const runtime = path.join(root, '.local', 'runtime');
const stateFile = path.join(runtime, 'app-state.json');
const stopFile = path.join(runtime, 'stop-request');
const origin = 'http://localhost:3000';
const windows = process.platform === 'win32';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
fs.mkdirSync(runtime, { recursive: true });

function state() { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return null; } }
function fresh(value) { const age = value ? Date.now() - value.heartbeat : Infinity; return age >= 0 && age < 15000; }
async function listening(host, port) {
  return new Promise(resolve => {
    const socket = net.connect({ host, port });
    const finish = value => { socket.destroy(); resolve(value); };
    socket.setTimeout(1000, () => finish(false));
    socket.once('connect', () => finish(true)); socket.once('error', () => finish(false));
  });
}
async function ready() {
  const current = state();
  if (!fresh(current) || !current.services?.frontend || !current.services?.api || !current.services?.worker) return false;
  try {
    const [page, api] = await Promise.all([
      fetch(`${origin}/`, { signal: AbortSignal.timeout(2500) }),
      fetch('http://127.0.0.1:8000/api/health', { signal: AbortSignal.timeout(2500) })
    ]);
    return page.ok && api.ok && (await api.json()).status === 'ok';
  } catch { return false; }
}

async function start() {
  if (!fresh(state())) {
    for (const [host, port] of [['127.0.0.1', 3000], ['::1', 3000], ['127.0.0.1', 8000]]) {
      if (await listening(host, port)) throw new Error(`Port ${port} (${host}) is already in use. No existing process was stopped. See docs/local-preview.md.`);
    }
    const python = path.join(root, '.venv', windows ? 'Scripts/python.exe' : 'bin/python');
    if (!fs.existsSync(python)) throw new Error('The backend virtual environment is missing. Follow docs/sender-setup.md.');
    if (!fs.existsSync(path.join(root, 'frontend', '.next', 'BUILD_ID'))) {
      console.log('Building the frontend…');
      const build = spawnSync(windows ? 'npm.cmd' : 'npm', ['run', 'build'], {
        cwd: path.join(root, 'frontend'), shell: windows, stdio: 'inherit', windowsHide: true
      });
      if (build.status !== 0) throw new Error('Frontend build failed. The app was not started.');
    }
    if (windows) {
      // WMI creates an independent local process, rather than a child tied to
      // a temporary agent terminal/job. Arguments are transferred as data.
      const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
      const command = [process.execPath, script, 'serve'].map(value => `"${value}"`).join(' ');
      const launch = spawnSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', `
        $startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
        $created = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
          CommandLine = $env:BAATCHEET_LOCAL_COMMAND
          CurrentDirectory = $env:BAATCHEET_LOCAL_ROOT
          ProcessStartupInformation = $startup
        }
        if ($created.ReturnValue -ne 0) { throw "Local launcher failed: $($created.ReturnValue)" }
        Write-Output $created.ProcessId
      `], { env: { ...process.env, BAATCHEET_LOCAL_COMMAND: command, BAATCHEET_LOCAL_ROOT: root }, encoding: 'utf8', windowsHide: true });
      if (launch.status !== 0) throw new Error(`Could not start the independent local app: ${launch.stderr || 'Windows process creation failed.'}`);
    } else {
      const child = spawn(process.execPath, [script, 'serve'], { cwd: root, detached: true, stdio: 'ignore' }); child.unref();
    }
  }
  for (let attempt = 0; attempt < 40; attempt++) {
    if (fresh(state()) && await ready()) { console.log(`BaatCheet is running: ${origin}\nIt keeps running after this launcher closes.\nLogs: ${runtime}`); return; }
    await delay(500);
  }
  throw new Error(`The app did not become ready. Check the *.log files in ${runtime}.`);
}

async function serve() {
  if (fresh(state())) return;
  const instance = `${process.pid}-${Date.now()}`;
  const children = new Map();
  const timers = new Set();
  let stopping = false;
  const log = text => fs.appendFileSync(path.join(runtime, 'launcher.log'), `${new Date().toISOString()} ${text}\n`);
  const writeState = () => fs.writeFileSync(stateFile, JSON.stringify({ root, instance, pid: process.pid, heartbeat: Date.now(), services: Object.fromEntries([...children].map(([name, child]) => [name, child.pid])) }));
  const python = path.join(root, '.venv', windows ? 'Scripts/python.exe' : 'bin/python');
  const definitions = [
    ['api', python, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000', '--no-access-log'], path.join(root, 'backend')],
    ['worker', python, ['-m', 'app.worker'], path.join(root, 'backend')],
    ['frontend', process.execPath, [path.join(root, 'frontend/node_modules/next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '3000'], path.join(root, 'frontend')]
  ];
  function launch(definition, failures = 0) {
    if (stopping) return;
    const [name, executable, args, cwd] = definition;
    const stdout = fs.openSync(path.join(runtime, `${name}.stdout.log`), 'a');
    const stderr = fs.openSync(path.join(runtime, `${name}.stderr.log`), 'a');
    const child = spawn(executable, args, { cwd, windowsHide: true, stdio: ['ignore', stdout, stderr], env: { ...process.env, FRONTEND_ORIGIN: origin, PYTHONUNBUFFERED: '1' } });
    fs.closeSync(stdout); fs.closeSync(stderr); children.set(name, child); writeState();
    child.on('error', () => log(`${name}: could not launch; inspect its stderr log.`));
    child.once('exit', (code) => {
      children.delete(name); writeState(); log(`${name}: exited (${code}).`);
      if (!stopping && failures < 3) {
        const timer = setTimeout(() => { timers.delete(timer); launch(definition, failures + 1); }, 2000); timers.add(timer);
      }
    });
  }
  // Some browsers resolve localhost to ::1 first. Bind only the IPv6 loopback
  // alias and proxy to the IPv4 frontend; never expose the app on the LAN.
  const ipv6 = http.createServer((request, response) => {
    const upstream = http.request({ hostname: '127.0.0.1', port: 3000, path: request.url, method: request.method, headers: request.headers }, incoming => {
      response.writeHead(incoming.statusCode || 502, incoming.headers); incoming.pipe(response);
    });
    upstream.on('error', () => { if (!response.headersSent) response.writeHead(503); response.end('BaatCheet is starting. Please refresh shortly.'); });
    request.pipe(upstream);
  });
  ipv6.on('error', () => log('IPv6 localhost alias unavailable; IPv4 remains available.'));
  ipv6.listen({ host: '::1', port: 3000, ipv6Only: true });
  const heartbeat = setInterval(() => {
    writeState();
    try { if (fs.readFileSync(stopFile, 'utf8') === instance) stop(); } catch {}
  }, 2000);
  function stop() {
    if (stopping) return; stopping = true;
    clearInterval(heartbeat); timers.forEach(clearTimeout); ipv6.close();
    // These are live ChildProcess handles launched by this supervisor only.
    // No PID is read from stale files or used to terminate another app.
    for (const child of children.values()) {
      if (child.exitCode !== null || !child.pid) continue;
      if (windows) spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      else child.kill('SIGTERM');
    }
    fs.writeFileSync(stateFile, JSON.stringify({ root, instance, pid: process.pid, heartbeat: 0, services: {} }));
    process.exit(0);
  }
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
  definitions.forEach(definition => launch(definition)); log('Local app supervisor started.');
}

try {
  const command = process.argv[2] || 'start';
  if (command === 'serve') await serve();
  else if (command === 'stop') {
    const current = state();
    if (!fresh(current)) console.log('No active BaatCheet launcher was found.');
    else {
      fs.writeFileSync(stopFile, current.instance); console.log('Stopping BaatCheet…');
      let stopped = false;
      for (let attempt = 0; attempt < 40; attempt++) {
        await delay(250);
        if (!fresh(state()) || state()?.instance !== current.instance) { stopped = true; break; }
      }
      if (!stopped) throw new Error(`Stop was requested but has not completed. Check ${runtime}.`);
      console.log('BaatCheet stopped.');
    }
  } else if (command === 'status') console.log(await ready() ? `Running: ${origin}` : `Not ready. Run Start-BaatCheet.cmd. Logs: ${runtime}`);
  else if (command === 'start') await start();
  else throw new Error('Use start, stop or status.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
