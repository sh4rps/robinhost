import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';
import * as mgr from './manager.js';
import * as inst from './installer.js';
import * as plg from './plugins.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

const app = express();
app.use(cors());
app.use(express.json());

// serve frontend build if present
const FRONTEND = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(FRONTEND)) app.use(express.static(FRONTEND));

// ---------- servers CRUD ----------
app.get('/api/servers', (req, res) => {
  const servers = store.loadServers().map((s) => ({
    ...s,
    status: mgr.isRunning(s.id) ? 'online' : (s.status || 'offline'),
    players: mgr.getPlayers(s.id),
  }));
  res.json(servers);
});

app.post('/api/servers', async (req, res) => {
  try {
    const { name, type, version, ram, location, maxPlayers, onlineMode, difficulty, gamemode, viewDistance, autoInstall } = req.body;
    const id = store.newId();
    const port = 25565 + Math.floor(Math.random() * 1000);
    const dir = store.serverDir(id);
    fs.mkdirSync(dir, { recursive: true });
    let jarFile = null;
    if (autoInstall !== false) {
      jarFile = await inst.installServerType(type || 'paper', version, dir);
    }
    const srv = {
      id, name: name || 'My Server', type: type || 'paper', version, ram: ram || 1024,
      location: location || 'mumbai', port, maxPlayers: maxPlayers || 20,
      onlineMode: onlineMode !== false, difficulty: difficulty || 'easy',
      gamemode: gamemode || 'survival', viewDistance: viewDistance || 10,
      jarFile, status: 'offline', createdAt: Date.now(),
    };
    const servers = store.loadServers();
    servers.push(srv);
    store.saveServers(servers);
    res.json(srv);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/servers/:id', (req, res) => {
  const s = store.getServer(req.params.id);
  if (!s) return res.status(404).json({ error: 'not found' });
  res.json({ ...s, status: mgr.isRunning(s.id) ? 'online' : (s.status || 'offline'), players: mgr.getPlayers(s.id) });
});

app.delete('/api/servers/:id', (req, res) => {
  if (mgr.isRunning(req.params.id)) mgr.stopServer(req.params.id);
  const servers = store.loadServers().filter((s) => s.id !== req.params.id);
  store.saveServers(servers);
  // remove dir
  const dir = store.serverDir(req.params.id);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  res.json({ ok: true });
});

app.post('/api/servers/:id/start', async (req, res) => {
  const s = store.getServer(req.params.id);
  if (!s) return res.status(404).json({ error: 'not found' });
  if (mgr.isRunning(s.id)) return res.json({ ok: true, status: 'already running' });
  try {
    await mgr.startServer(s);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/servers/:id/stop', (req, res) => {
  mgr.stopServer(req.params.id);
  res.json({ ok: true });
});

app.post('/api/servers/:id/restart', async (req, res) => {
  const s = store.getServer(req.params.id);
  if (!s) return res.status(404).json({ error: 'not found' });
  mgr.stopServer(s.id);
  setTimeout(async () => {
    try { await mgr.startServer(s); } catch {}
  }, 2000);
  res.json({ ok: true });
});

app.post('/api/servers/:id/command', (req, res) => {
  try {
    mgr.sendCommand(req.params.id, req.body.command || '');
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ---------- files ----------
const upload = multer({ dest: '/tmp/robinhost-uploads' });
function safePath(id, rel) {
  const base = store.serverDir(id);
  const target = path.resolve(base, (rel || '').replace(/^\/+/, ''));
  if (!target.startsWith(base)) throw new Error('invalid path');
  return target;
}

app.get('/api/servers/:id/files', (req, res) => {
  try {
    const dir = safePath(req.params.id, req.query.path || '');
    if (!fs.existsSync(dir)) return res.json([]);
    const entries = fs.readdirSync(dir, { withFileTypes: true }).map((e) => {
      const full = path.join(dir, e.name);
      const stat = fs.statSync(full);
      return { name: e.name, isDir: e.isDirectory(), size: e.isDirectory() ? 0 : stat.size, mtime: stat.mtimeMs };
    });
    res.json(entries);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/servers/:id/file', (req, res) => {
  try {
    const fp = safePath(req.params.id, req.query.path || '');
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) return res.status(404).json({ error: 'not found' });
    res.sendFile(fp);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/servers/:id/file/content', (req, res) => {
  try {
    const fp = safePath(req.params.id, req.query.path || '');
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) return res.status(404).json({ error: 'not found' });
    const content = fs.readFileSync(fp, 'utf8');
    res.json({ content });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/servers/:id/file/content', (req, res) => {
  try {
    const fp = safePath(req.params.id, req.body.path || '');
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, req.body.content || '');
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/servers/:id/mkdir', (req, res) => {
  try {
    const fp = safePath(req.params.id, req.body.path || '');
    fs.mkdirSync(fp, { recursive: true });
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.delete('/api/servers/:id/file', (req, res) => {
  try {
    const fp = safePath(req.params.id, req.query.path || '');
    const stat = fs.statSync(fp);
    if (stat.isDirectory()) fs.rmSync(fp, { recursive: true, force: true });
    else fs.unlinkSync(fp);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/servers/:id/upload', upload.single('file'), (req, res) => {
  try {
    const dir = safePath(req.params.id, req.body.path || '');
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, req.file.originalname);
    fs.renameSync(req.file.path, dest);
    res.json({ ok: true, name: req.file.originalname });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ---------- plugins ----------
app.get('/api/plugins/search', async (req, res) => {
  try {
    const results = await plg.searchPlugins(req.query.q || '');
    res.json(results);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/plugins/:slug/versions', async (req, res) => {
  try {
    const versions = await plg.getPluginVersions(req.params.slug, req.query.gameVersion);
    res.json(versions.map((v) => ({
      id: v.id, name: v.name, version_number: v.version_number,
      game_versions: v.game_versions, loaders: v.loaders,
      file: plg.primaryFile(v),
    })));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/servers/:id/plugins', (req, res) => {
  try {
    const dir = path.join(store.serverDir(req.params.id), 'plugins');
    if (!fs.existsSync(dir)) return res.json([]);
    const entries = fs.readdirSync(dir).filter((f) => f.endsWith('.jar')).map((f) => {
      const stat = fs.statSync(path.join(dir, f));
      return { name: f, size: stat.size, mtime: stat.mtimeMs };
    });
    res.json(entries);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/servers/:id/plugins/install', async (req, res) => {
  try {
    const { url, filename } = req.body;
    if (!url || !filename) return res.status(400).json({ error: 'url and filename required' });
    const dir = path.join(store.serverDir(req.params.id), 'plugins');
    fs.mkdirSync(dir, { recursive: true });
    const safeName = path.basename(filename);
    const dest = path.join(dir, safeName);
    await plg.downloadFile(url, dest);
    res.json({ ok: true, name: safeName });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/servers/:id/plugins/:name', (req, res) => {
  try {
    const dir = path.join(store.serverDir(req.params.id), 'plugins');
    const fp = path.join(dir, path.basename(req.params.name));
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ---------- info (public ip) ----------
let cachedIp = null;
app.get('/api/info', async (req, res) => {
  if (!cachedIp) {
    try {
      cachedIp = await new Promise((resolve, reject) => {
        https.get('https://api.ipify.org?format=json', { headers: { 'User-Agent': 'RobinHost/1.0' } }, (r) => {
          let d = '';
          r.on('data', (c) => (d += c));
          r.on('end', () => { try { resolve(JSON.parse(d).ip); } catch (e) { reject(e); } });
        }).on('error', reject);
      });
    } catch {
      // fallback to local interface
      const os = await import('node:os');
      const nets = os.networkInterfaces();
      for (const name of Object.keys(nets)) {
        for (const n of nets[name] || []) {
          if (n.family === 'IPv4' && !n.internal) { cachedIp = n.address; break; }
        }
        if (cachedIp) break;
      }
      if (!cachedIp) cachedIp = '127.0.0.1';
    }
  }
  res.json({ ip: cachedIp });
});

// ---------- meta ----------
app.get('/api/locations', (req, res) => res.json(inst.LOCATIONS));
app.get('/api/types', (req, res) => res.json(inst.SERVER_TYPES));
app.get('/api/versions', async (req, res) => {
  try { res.json(await inst.listVersions()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// spa fallback
app.get('*', (req, res) => {
  const index = path.join(FRONTEND, 'index.html');
  if (fs.existsSync(index)) res.sendFile(index);
  else res.status(404).send('Frontend not built. Run npm run build in frontend.');
});

const server = app.listen(PORT, () => console.log('Robin Host backend on port', PORT));

// ---------- websocket console ----------
const wss = new WebSocketServer({ server, path: '/ws/console' });
wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://x');
  const id = url.searchParams.get('id');
  if (!id) { ws.close(); return; }
  const unsub = mgr.subscribe(id, (line) => {
    try { ws.send(JSON.stringify({ type: 'log', line })); } catch {}
  });
  ws.on('message', (msg) => {
    try {
      const data = JSON.parse(msg.toString());
      if (data.type === 'command') mgr.sendCommand(id, data.command);
    } catch {}
  });
  ws.on('close', unsub);
});
