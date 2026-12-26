import { Routes, Route, Link, useParams, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Dashboard from './pages/Dashboard.jsx';
import CreateServer from './pages/CreateServer.jsx';
import ServerDetail from './pages/ServerDetail.jsx';

export default function App() {
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">🪶 Robin Host</div>
        <nav>
          <Link to="/">Dashboard</Link>
          <Link to="/create">Create Server</Link>
        </nav>
        <div className="sidefoot">Minecraft Hosting · India</div>
      </aside>
      <main className="content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/create" element={<CreateServer />} />
          <Route path="/server/:id" element={<ServerDetail />} />
        </Routes>
      </main>
    </div>
  );
}
