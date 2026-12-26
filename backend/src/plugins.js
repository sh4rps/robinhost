import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';

const API = 'https://api.modrinth.com/v2';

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

export async function searchPlugins(q) {
  const query = encodeURIComponent(q || '');
  const url = `${API}/search?query=${query}&facets=[["project_type:plugin"]]&limit=20`;
  const data = await fetchJson(url);
  return (data.hits || []).map((h) => ({
    id: h.project_id,
    slug: h.slug,
    title: h.title,
    description: h.description,
    downloads: h.downloads,
    icon: h.icon_url,
    categories: h.categories || [],
  }));
}

export async function getPluginVersions(slug, gameVersion) {
  const url = `${API}/project/${slug}/versionp;
  const data = await fetchJson(url);
  const list = Array.isArray(data) ? data : [];
  // prefer paper/bukkit/spigot loaders
  const preferred = list.filter((v) =>
    (v.loaders || []).some((l) => ['paper', 'bukkit', 'spigot', 'purpur'].includes(l.toLowerCase()))
  );
  const source = preferred.length ? preferred : list;
  if (gameVersion) {
    const gv = source.filter((v) => (v.game_versions || []).includes(gameVersion));
    if (gv.length) return gv;
  }
  return source.slice(0, 5);
}

export function primaryFile(version) {
  const files = version.files || [];
  const primary = files.find((f) => f.primary) || files[0];
  return primary ? { url: primary.url, filename: primary.filename, size: primary.size } : null;
}

export function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, { headers: { 'User-Agent': 'RobinHost/1.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        try { fs.unlinkSync(dest); } catch {}
        return downloadFile(res.headers.location, dest).then(resolve).catch(reject);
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
