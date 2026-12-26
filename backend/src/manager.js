import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { serverDir, updateServer } from './store.js';

const running = new Map(); // id -> { proc, lines: [], listeners: Set }

export function getStatus(id) {
  const r = running.get(id);
  if (!r) return 'offline';
  if (r.proc.exitCode !== null) return 'offline';
  return 'online';
}

export function getRuntime(id) {
  return running.get(id) || null;
}

export function subscribe(id, cb) {
  let r = running.get(id);
  if (!r) {
    r = { proc: null, lines: [], listeners: new Set(), players: new Set() };
    running.set(id, r);
  }
  r.listeners.add(cb);
  // replay recent lines
  r.lines.slice(-200).forEach((l) => cb(l));
  return () => r.listeners.delete(cb);
}

function broadcast(r, line) {
  r.lines.push(line);
  if (r.lines.length > 2000) r.lines.shift();
  for (const cb of r.listeners) {
    try { cb(line); } catch {}
  }
  // parse players
  const join = line.match(/(\w+) joined the game/);
  if (join) r.players.add(join[1]);
  const leave = line.match(/(\w+) left the game/);
  if (leave) r.players.delete(leave[1]);
}

export async function startServer(srv) {
  const dir = serverDir(srv.id);
  fs.mkdirSync(dir, { recursive: true });
  // eula
  fs.writeFileSync(path.join(dir, 'eula.txt'), 'eula=true\n');
  // server.properties
  const props = [
    'motd=' + (srv.name || 'Robin Host Server'),
    'server-port=' + srv.port,
    'max-players=' + (srv.maxPlayers || 20),
    'online-mode=' + (srv.onlineMode ? 'true' : 'false'),
    'difficulty=' + (srv.difficulty || 'easy'),
    'gamemode=' + (srv.gamemode || 'survival'),
    'view-distance=' + (srv.viewDistance || 10),
    'enable-command-block=true',
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(dir, 'server.properties'), props);

  // find jar
  let jar = srv.jarFile;
  if (!jar || !fs.existsSync(path.join(dir, jar))) {
    // try any jar
    const jars = fs.readdirSync(dir).filter((f) => f.endsWith('.jar'));
    if (jars.length) jar = jars[0];
  }
  if (!jar || !fs.existsSync(path.join(dir, jar))) {
    throw new Error('No server jar found. Upload a server jar or use auto-install.');
  }

  const java = process.env.JAVA_HOME ? process.env.JAVA_HOME + '/bin/java' : 'java';
  const ram = srv.ram || 1024;
  const args = [`-Xmx${ram}M`, `-Xms${Math.min(ram, 512)}M`, '-jar', jar, 'nogui'];
  const proc = spawn(java, args, { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] });

  const r = { proc, lines: [], listeners: new Set(), players: new Set(), startedAt: Date.now() };
  running.set(srv.id, r);

  const handle = (data) => {
    String(data).split(/\r?\n/).forEach((l) => {
      if (l.trim() === '') return;
      broadcast(r, l);
    });
  };
  proc.stdout.on('data', handle);
  proc.stderr.on('data', handle);
  proc.on('exit', (code) => {
    broadcast(r, `[Robin Host] Server stopped (exit code ${code}).`);
    updateServer(srv.id, { status: 'offline', pid: null });
  });
  updateServer(srv.id, { status: 'online', pid: proc.pid });
  broadcast(r, `[Robin Host] Starting ${srv.name} on port ${srv.port}...`);
  return r;
}

export function stopServer(id) {
  const r = running.get(id);
  if (!r || !r.proc) return;
  try { r.proc.stdin.write('stop\n'); } catch {}
  setTimeout(() => {
    if (r.proc && r.proc.exitCode === null) {
      try { r.proc.kill('SIGTERM'); } catch {}
    }
  }, 15000);
}

export function sendCommand(id, cmd) {
  const r = running.get(id);
  if (!r || !r.proc) throw new Error('Server is offline');
  r.proc.stdin.write(cmd + '\n');
}

export function getPlayers(id) {
  const r = running.get(id);
  return r ? [...r.players] : [];
}

export function isRunning(id) {
  const r = running.get(id);
  return !!(r && r.proc && r.proc.exitCode === null);
}
