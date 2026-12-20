import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import CollectionsPanel from './CollectionsPanel';

export default function Layout({ children, onOpenHistory, onLoadRequest }) {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          className="btn btn-ghost icon-btn"
          aria-label="Toggle collections sidebar"
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen((v) => !v)}
        >
          ☰
        </button>
        <h1 className="brand small">Req<span>Flow</span></h1>
        <div className="topbar-spacer" />
        <button className="btn btn-ghost" onClick={onOpenHistory}>History</button>
        <span className="user-chip" title={user.email}>{user.name}</span>
        <button className="btn btn-ghost" onClick={logout}>Log out</button>
      </header>

      <div className="app-body">
        <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Collections">
          <CollectionsPanel
            onLoadRequest={(req) => { onLoadRequest(req); setSidebarOpen(false); }}
          />
        </aside>
        <main className="main-panel">{children}</main>
      </div>
    </div>
  );
}
