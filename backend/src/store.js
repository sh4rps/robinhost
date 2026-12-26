import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const ROOT = process.env.ROBINHOST_DATA || path.join(process.cwd(), 'data');
export const SERVERS_DIR = path.join(ROOT, 'servers');
const DB_FILE = path.join(ROOT, 'servers.json');

fs.mkdirSync(SERVERS_DIR, { recursive: true });

export function loadServers() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return [];
  }
}

export function saveServers(servers) {
  fs.mkdirSync(ROOT, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(servers, null, 2));
}

export function getServer(id) {
  return loadServers().find((s) => s.id === id) || null;
}

export function serverDir(id) {
  return path.join(SERVERS_DIR, id);
}

export function updateServer(id, patch) {
  const servers = loadServers();
  const i = servers.findIndex((s) => s.id === id);
  if (i === -1) return null;
  servers[i] = { ...servers[i], ...patch };
  saveServers(servers);
  return servers[i];
}

export function newId() {
  return crypto.randomBytes(4).toString('hex');
}
