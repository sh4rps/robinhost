import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

export default function Dashboard() {
  const [servers, setServers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [publicIp, setPublicIp] = useState('');
  const nav = useNavigate();
  const load = async () => {
    const r = await fetch('/api/servers');
    setServers(await r.json());
    setLoading(false);
  };
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);
  useEffect(() => { fetch('/api/info').then((r) => r.json()).then((d) => setPublicIp(d.ip)).catch(() => {}); }, []);
  const addressOf = (s) => (publicIp || location.hostname) + ':' + s.port;

  const del = async (id) => {
    if (!confirm('Delete server?')) return;
    await fetch('/api/servers/' + id, { method: 'DELETE' });
    load();
  };
  const toggle = async (s) => {
    if (s.status === 'online') await fetch('/api/servers/' + s.id + '/stop', { method: 'POST' });
    else await fetch('/api/servers/' + s.id + '/start', { method: 'POST' });
    setTimeout(load, 500);
  };

  const online = servers.filter((s) => s.status === 'online').length;
  return (
    <div>
      <h1>Dashboard</h1>
      <div className="grid" style={{ marginBottom: 20 }}>
        <div className="card"><div className="stat">{servers.length}</div><div style={{ color: 'var(--muted)' }}>Total Servers</div></div>
        <div className="card"><div className="stat">{online}</div><div style={{ color: 'var(--muted)' }}>Online</div></div>
        <div className="card"><div className="stat">{servers.reduce((a, s) => a + (s.players?.length || 0), 0)}</div><div style={{ color: 'var(--muted)' }}>Players Online</div></div>
      </div>
      {loading ? <p>Loading...</p> : (
        <div className="card">
          <table className="table">
            <thead><tr><th>Name</th><th>Type</th><th>Version</th><th>Location</th><th>Address</th><th>Status</th><th>Players</th><th>Actions</th></tr></thead>
            <tbody>
              {servers.map((s) => (
                <tr key={s.id}>
                  <td><Link to={'/server/' + s.id} style={{ color: 'var(--accent)' }}>{s.name}</Link></td>
                  <td>{s.type}</td>
                  <td>{s.version}</td>
                  <td>{s.location}</td>
                  <td>{addressOf(s)} <button className="btn secondary" style={{ padding: '1px 6px', fontSize: 11, marginLeft: 4 }} onClick={() => navigator.clipboard?.writeText(addressOf(s))}>Copy</button></td>
                  <td><span className={'badge ' + s.status}>{s.status}</span></td>
                  <td>{s.players?.length || 0}/{s.maxPlayers}</td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button className={'btn ' + (s.status === 'online' ? 'danger' : '')} onClick={() => toggle(s)}>{s.status === 'online' ? 'Stop' : 'Start'}</button>
                    <button className="btn secondary" onClick={() => nav('/server/' + s.id)}>Manage</button>
                    <button className="btn danger" onClick={() => del(s.id)}>Delete</button>
                  </td>
                </tr>
              ))}
              {servers.length === 0 && <tr><td colSpan="8" style={{ textAlign: 'center', color: 'var(--muted)' }}>No servers yet. Create one!</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
