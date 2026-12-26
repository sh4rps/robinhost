import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { serverDir } from './store.js';

export const LOCATIONS = [
  { id: 'mumbai', name: 'Mumbai, India', flag: '🇮🇳', ping: 'Low (India)' },
  { id: 'delhi', name: 'Delhi, India', flag: '🇮🇳', ping: 'Low (India)' },
  { id: 'singapore', name: 'Singapore', flag: '🇸🇬', ping: 'Medium' },
  { id: 'frankfurt', name: 'Frankfurt, Germany', flag: '🇩🇪', ping: 'Medium' },
  { id: 'newyork', name: 'New York, USA', flag: '🇺🇸', ping: 'High' },
];

export const SERVER_TYPES = [
  { id: 'paper', name: 'Paper', desc: 'Optimized, plugin support (recommended)' },
  { id: 'vanilla', name: 'Vanilla', desc: 'Official Minecraft server' },
  { id: 'fabric', name: 'Fabric', desc: 'Mod support (Fabric)' },
];

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'RobinHost/1.0' } }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, { headers: { 'User-Agent': 'RobinHost/1.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        fs.unlinkSync(dest);
        return download(res.headers.location, dest).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        file.close();
        return reject(new Error('HTTP ' + res.statusCode));
      }
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve()));
    }).on('error', (e) => { try { fs.unlinkSync(dest); } catch {} reject(e); });
  });
}

export async function installPaper(version, dir) {
  const build = await fetchJson(`https://fill.papermc.io/v3/projects/paper/versions/${version}/builds/latest`);
  const dl = build.downloads && build.downloads['server:default'];
  if (!dl || !dl.url) throw new Error('No build for ' + version);
  const fileName = dl.name;
  const dest = path.join(dir, fileName);
  await download(dl.url, dest);
  return fileName;
}

export async function installVanilla(version, dir) {
  // Mojang version manifest
  const manifest = await fetchJson('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
  const v = manifest.versions.find((x) => x.id === version);
  if (!v) throw new Error('Unknown version ' + version);
  const versionJson = await fetchJson(v.url);
  const url = versionJson.downloads.server.url;
  const fileName = `minecraft_server.${version}.jar`;
  const dest = path.join(dir, fileName);
  await download(url, dest);
  return fileName;
}

export async function installFabric(version, dir) {
  // Fabric installer (latest)
  // download installer jar
  const installerUrl = 'https://maven.fabricmc.net/net/fabricmc/fabric-installer/latest/fabric-installer-latest.jar';
  const installerPath = path.join(dir, 'fabric-installer.jar');
  await download(installerUrl, installerPath);
  // run installer to create server
  const { spawnSync } = await import('node:child_process');
  const java = process.env.JAVA_HOME ? process.env.JAVA_HOME + '/bin/java' : 'java';
  const res = spawnSync(java, ['-jar', 'fabric-installer.jar', 'server', '-mcversion', version, '-dir', dir, '-noprofile'], { cwd: dir, encoding: 'utf8' });
  if (res.status !== 0) throw new Error('Fabric install failed: ' + (res.stderr || res.stdout));
  // find server jar
  const jars = fs.readdirSync(dir).filter((f) => f.startsWith('fabric-server') && f.endsWith('.jar'));
  if (!jars.length) throw new Error('Fabric server jar not found');
  return jars[0];
}

export async function installServerType(type, version, dir) {
  if (type === 'paper') return installPaper(version, dir);
  if (type === 'vanilla') return installVanilla(version, dir);
  if (type === 'fabric') return installFabric(version, dir);
  throw new Error('Unknown type ' + type);
}

export async function listVersions() {
  // Paper versions
  let paperVersions = [];
  try {
    const p = await fetchJson('https://fill.papermc.io/v3/projects/paper/versions');
    paperVersions = (p.versions || []).map((v) => v.version.id).slice(0, 20);
  } catch {}
  // Vanilla versions from mojang (release only, last 20)
  let vanillaVersions = [];
  try {
    const m = await fetchJson('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
    vanillaVersions = m.versions.filter((v) => v.type === 'release').slice(0, 20).map((v) => v.id);
  } catch {}
  return { paper: paperVersions, vanilla: vanillaVersions };
}
