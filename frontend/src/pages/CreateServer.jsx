import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function CreateServer() {
  const nav = useNavigate();
  const [name, setName] = useState('My Server');
  const [type, setType] = useState('paper');
  const [version, setVersion] = useState('');
  const [versions, setVersions] = useState({ paper: [], vanilla: [] });
  const [ram, setRam] = useState(1024);
  const [location, setLocation] = useState('mumbai');
  const [locations, setLocations] = useState([]);
  const [maxPlayers, setMaxPlayers] = useState(20);
  const [onlineMode, setOnlineMode] = useState(false);
  const [difficulty, setDifficulty] = useState('easy');
  const [gamemode, setGamemode] = useState('survival');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    fetch('/api/versions').then((r) => r.json()).then((v) => {
      setVersions(v);
      setVersion((v.paper && v.paper[0]) || (v.vanilla && v.vanilla[0]) || '');
    });
    fetch('/api/locations').then((r) => r.json()).then(setLocations);
  }, []);

  useEffect(() => {
    // set version when type changes
    if (type === 'paper' && versions.paper?.length) setVersion(versions.paper[0]);
    if (type === 'vanilla' && versions.vanilla?.length) setVersion(versions.vanilla[0]);
    if (type === 'fabric' && versions.vanilla?.length) setVersion(versions.vanilla[0]);
  }, [type, versions]);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMsg('Installing server (downloading jar)... this may take a minute.');
    try {
      const r = await fetch('/api/servers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, type, version, ram, location, maxPlayers, onlineMode, difficulty, gamemode, autoInstall: true }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'failed');
      nav('/server/' + data.id);
    } catch (e) {
      setMsg('Error: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  const verList = type === 'paper' ? versions.paper : versions.vanilla;

  return (
    <div>
      <h1>Create Server</h1>
      <div className="card">
        <form onSubmit={submit}>
          <div className="row">
            <div className="col"><label>Server Name</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} required /></div>
            <div className="col"><label>Type</label>
              <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="paper">Paper</option>
                <option value="vanilla">Vanilla</option>
                <option value="fabric">Fabric</option>
              </select>
            </div>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <div className="col"><label>Version</label>
              <select className="input" value={version} onChange={(e) => setVersion(e.target.value)}>
                {verList.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="col"><label>Location</label>
              <select className="input" value={location} onChange={(e) => setLocation(e.target.value)}>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.flag} {l.name} — {l.ping}</option>)}
              </select>
            </div>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <div className="col"><label>RAM (MB)</label><input className="input" type="number" value={ram} onChange={(e) => setRam(+e.target.value)} /></div>
            <div className="col"><label>Max Players</label><input className="input" type="number" value={maxPlayers} onChange={(e) => setMaxPlayers(+e.target.value)} /></div>
            <div className="col"><label>Difficulty</label>
              <select className="input" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option>peaceful</option><option>easy</option><option>normal</option><option>hard</option>
              </select>
            </div>
            <div className="col"><label>Gamemode</label>
              <select className="input" value={gamemode} onChange={(e) => setGamemode(e.target.value)}>
                <option>survival</option><option>creative</option><option>adventure</option><option>spectator</option>
              </select>
            </div>
          </div>
          <div style={{ marginTop: 12 }}>
            <label><input type="checkbox" checked={onlineMode} onChange={(e) => setOnlineMode(e.target.checked)} /> Online mode (requires valid Minecraft accounts)</label>
          </div>
          <div style={{ marginTop: 16 }}>
            <button className="btn" disabled={loading}>{loading ? 'Creating...' : 'Create Server'}</button>
          </div>
          {msg && <p style={{ color: 'var(--muted)', marginTop: 10 }}>{msg}</p>}
        </form>
      </div>
    </div>
  );
}
