import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

export default function ServerDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [srv, setSrv] = useState(null);
  const [tab, setTab] = useState('console');
  const [cmd, setCmd] = useState('');
  const [logs, setLogs] = useState([]);
  const [players, setPlayers] = useState([]);
  const [path, setPath] = useState('');
  const [files, setFiles] = useState([]);
  const [editing, setEditing] = useState(null); // {path, content}
  const [plugins, setPlugins] = useState([]);
  const [pluginQuery, setPluginQuery] = useState('');
  const [pluginResults, setPluginResults] = useState([]);
  const [pluginMsg, setPluginMsg] = useState('');
  const [publicIp, setPublicIp] = useState('');
  const wsRef = useRef(null);
  const consoleRef = useRef(null);

  const load = async () => {
    const r = await fetch('/api/servers/' + id);
    if (r.ok) setSrv(await r.json());
  };
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [id]);
  useEffect(() => { fetch('/api/info').then((r) => r.json()).then((d) => setPublicIp(d.ip)).catch(() => {}); }, []);

  useEffect(() => {
    if (tab !== 'console') return;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(proto + '://' + location.host + '/ws/console?id=' + id);
    wsRef.current = ws;
    ws.onmessage = (e) => {
      const d = JSON.parse(e.data);
      if (d.type === 'log') setLogs((l) => [...l.slice(-500), d.line]);
    };
    return () => ws.close();
  }, [id, tab]);

  useEffect(() => {
    if (consoleRef.current) consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
  }, [logs]);

  useEffect(() => {
    if (tab === 'files') loadFiles(path);
    if (tab === 'players' && srv) setPlayers(srv.players || []);
    if (tab === 'plugins') loadPlugins();
  }, [tab, path]);

  const loadFiles = async (p) => {
    const r = await fetch('/api/servers/' + id + '/files?path=' + encodeURIComponent(p));
    setFiles(await r.json());
  };

  const loadPlugins = async () => {
    const r = await fetch('/api/servers/' + id + '/plugins');
    if (r.ok) setPlugins(await r.json());
  };
  const searchPlugins = async () => {
    if (!pluginQuery.trim()) return;
    const r = await fetch('/api/plugins/search?q=' + encodeURIComponent(pluginQuery));
    if (r.ok) setPluginResults(await r.json());
  };
  const installPlugin = async (slug) => {
    setPluginMsg('Installing ' + slug + '...');
    try {
      const r = await fetch('/api/plugins/' + slug + '/versions');
      const versions = await r.json();
      if (!Array.isArray(versions) || !versions.length) throw new Error('No versions');
      const v = versions[0];
      if (!v.file) throw new Error('No file');
      const ir = await fetch('/api/servers/' + id + '/plugins/install', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: v.file.url, filename: v.file.filename }),
      });
      const d = await ir.json();
      if (!ir.ok) throw new Error(d.error || 'failed');
      setPluginMsg('Installed ' + d.name);
      loadPlugins();
    } catch (e) {
      setPluginMsg('Error: ' + e.message);
    }
  };
  const deletePlugin = async (name) => {
    if (!confirm('Delete ' + name + '?')) return;
    await fetch('/api/servers/' + id + '/plugins/' + encodeURIComponent(name), { method: 'DELETE' });
    loadPlugins();
  };

  const sendCmd = (e) => {
    e.preventDefault();
    if (!cmd.trim()) return;
    fetch('/api/servers/' + id + '/command', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: cmd }) });
    setCmd('');
  };

  const start = async () => { await fetch('/api/servers/' + id + '/start', { method: 'POST' }); setTimeout(load, 500); };
  const stop = async () => { await fetch('/api/servers/' + id + '/stop', { method: 'POST' }); setTimeout(load, 500); };

  const openFile = async (f) => {
    const full = path ? path + '/' + f.name : f.name;
    if (f.isDir) { setPath(full); return; }
    // try text
    const r = await fetch('/api/servers/' + id + '/file/content?path=' + encodeURIComponent(full));
    if (r.ok) {
      const d = await r.json();
      setEditing({ path: full, content: d.content });
    } else {
      // download
      window.open('/api/servers/' + id + '/file?path=' + encodeURIComponent(full), '_blank');
    }
  };
  const saveFile = async () => {
    await fetch('/api/servers/' + id + '/file/content', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: editing.path, content: editing.content }) });
    setEditing(null);
  };
  const deleteFile = async (f) => {
    if (!confirm('Delete ' + f.name + '?')) return;
    const full = path ? path + '/' + f.name : f.name;
    await fetch('/api/servers/' + id + '/file?path=' + encodeURIComponent(full), { method: 'DELETE' });
    loadFiles(path);
  };
  const uploadFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('path', path);
    await fetch('/api/servers/' + id + '/upload', { method: 'POST', body: fd });
    loadFiles(path);
    e.target.value = '';
  };
  const mkdir = async () => {
    const n = prompt('Folder name');
    if (!n) return;
    const full = path ? path + '/' + n : n;
    await fetch('/api/servers/' + id + '/mkdir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: full }) });
    loadFiles(path);
  };

  if (!srv) return <p>Loading...</p>;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h1>{srv.name} <span className={'badge ' + srv.status}>{srv.status}</span></h1>
        <div style={{ display: 'flex', gap: 8 }}>
          {srv.status !== 'online' ? <button className="btn" onClick={start}>Start</button> : <button className="btn danger" onClick={stop}>Stop</button>}
          <button className="btn secondary" onClick={() => nav('/')}>Back</button>
        </div>
      </div>
      <div className="card" style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, color: 'var(--muted)' }}>
        <span>Type: {srv.type}</span>
        <span>Version: {srv.version}</span>
        <span>Location: {srv.location}</span>
        <span>Port: {srv.port}</span>
        <span>RAM: {srv.ram}MB</span>
        <span>Players: {srv.players?.length || 0}/{srv.maxPlayers}</span>
        <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
          IP: {publicIp || location.hostname}:{srv.port}
          {(publicIp || location.hostname) && <button className="btn secondary" style={{ marginLeft: 8, padding: '2px 8px', fontSize: 12 }} onClick={() => navigator.clipboard?.writeText((publicIp || location.hostname) + ':' + srv.port)}>Copy</button>}
        </span>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {['console', 'players', 'files', 'plugins', 'settings'].map((t) => (
          <button key={t} className={'btn ' + (tab === t ? '' : 'secondary')} onClick={() => setTab(t)}>{t.charAt(0).toUpperCase() + t.slice(1)}</button>
        ))}
      </div>

      {tab === 'console' && (
        <div className="card">
          <div className="console" ref={consoleRef}>{logs.join('\n')}</div>
          <form onSubmit={sendCmd} style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <input className="input" value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="Type command (e.g. say hello)" />
            <button className="btn" type="submit">Send</button>
          </form>
        </div>
      )}

      {tab === 'players' && (
        <div className="card">
          <h2>Players Online ({players.length})</h2>
          {players.length === 0 ? <p style={{ color: 'var(--muted)' }}>No players online.</p> : (
            <ul>{players.map((p) => <li key={p}>{p}</li>)}</ul>
          )}
        </div>
      )}

      {tab === 'files' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <div>
              <button className="btn secondary" onClick={() => { const parts = path.split('/').filter(Boolean); parts.pop(); setPath(parts.join('/')); }}>⬆ Up</button>
              <span style={{ marginLeft: 10, color: 'var(--muted)' }}>/{path}</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <label className="btn secondary" style={{ cursor: 'pointer' }}>Upload <input type="file" style={{ display: 'none' }} onChange={uploadFile} /></label>
              <button className="btn secondary" onClick={mkdir}>New Folder</button>
            </div>
          </div>
          {editing ? (
            <div>
              <h3>Editing {editing.path}</h3>
              <textarea className="input" style={{ height: 400, fontFamily: 'monospace' }} value={editing.content} onChange={(e) => setEditing({ ...editing, content: e.target.value })} />
              <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                <button className="btn" onClick={saveFile}>Save</button>
                <button className="btn secondary" onClick={() => setEditing(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <ul className="filelist">
              {files.map((f) => (
                <li key={f.name}>
                  <span onClick={() => openFile(f)}>{f.isDir ? '📁' : '📄'} {f.name} {!f.isDir && <span style={{ color: 'var(--muted)', marginLeft: 8, fontSize: 12 }}>{(f.size / 1024).toFixed(1)} KB</span>}</span>
                  <span>
                    {!f.isDir && <a href={'/api/servers/' + id + '/file?path=' + encodeURIComponent(path ? path + '/' + f.name : f.name)} style={{ color: 'var(--accent)', marginRight: 10, textDecoration: 'none' }} download>⬇</a>}
                    <button className="btn danger" style={{ padding: '2px 8px', fontSize: 12 }} onClick={() => deleteFile(f)}>✕</button>
                  </span>
                </li>
              ))}
              {files.length === 0 && <li style={{ color: 'var(--muted)' }}>Empty folder</li>}
            </ul>
          )}
        </div>
      )}

      {tab === 'plugins' && (
        <div className="card">
          <h2>Plugins</h2>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input className="input" value={pluginQuery} onChange={(e) => setPluginQuery(e.target.value)} placeholder="Search plugins (Modrinth)" onKeyDown={(e) => { if (e.key === 'Enter') searchPlugins(); }} />
            <button className="btn" onClick={searchPlugins}>Search</button>
          </div>
          {pluginMsg && <p style={{ color: 'var(--muted)', marginBottom: 10 }}>{pluginMsg}</p>}
          {pluginResults.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <h3>Search Results</h3>
              <ul className="filelist">
                {pluginResults.map((p) => (
                  <li key={p.id}>
                    <span>{p.icon && <img src={p.icon} alt="" style={{ width: 24, height: 24, verticalAlign: 'middle', marginRight: 8 }} />} {p.title} <span style={{ color: 'var(--muted)', fontSize: 12 }}>{p.description}</span></span>
                    <button className="btn" style={{ padding: '2px 8px', fontSize: 12 }} onClick={() => installPlugin(p.slug)}>Install</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <h3>Installed Plugins</h3>
          {plugins.length === 0 ? <p style={{ color: 'var(--muted)' }}>No plugins installed.</p> : (
            <ul className="filelist">
              {plugins.map((p) => (
                <li key={p.name}>
                  <span>🧩 {p.name} <span style={{ color: 'var(--muted)', fontSize: 12 }}>{(p.size / 1024).toFixed(1)} KB</span></span>
                  <button className="btn danger" style={{ padding: '2px 8px', fontSize: 12 }} onClick={() => deletePlugin(p.name)}>✕</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <div className="card">
          <p style={{ color: 'var(--muted)' }}>Server settings are set at creation. To change, recreate server or edit server.properties in Files tab.</p>
          <pre style={{ background: '#050a08', padding: 10, borderRadius: 8, overflow: 'auto' }}>
{JSON.stringify(srv, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
