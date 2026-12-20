import { useState } from 'react';
import api, { apiError } from '../services/api';
import useHistory from '../hooks/useHistory';

function statusClass(status) {
  if (!status) return 'err';
  if (status < 400) return 'ok';
  if (status < 500) return 'warn';
  return 'err';
}

export default function HistoryPanel({ open, onClose, onReplayed }) {
  const { items, total, page, setPage, method, setMethod, search, setSearch, loading, refresh } = useHistory();
  const [detail, setDetail] = useState(null);
  const [msg, setMsg] = useState('');

  if (!open) return null;

  async function view(id) {
    setMsg('');
    try {
      const res = await api.get(`/history/${id}`);
      setDetail(res.data.data.record);
    } catch (err) {
      setMsg(apiError(err));
    }
  }

  async function replay(id) {
    setMsg('Replaying…');
    try {
      const res = await api.post(`/history/${id}/replay`);
      onReplayed?.(res.data.data); // show result in the viewer
      setMsg('');
      refresh();
    } catch (err) {
      setMsg(apiError(err, 'Replay failed'));
      refresh();
    }
  }

  async function remove(id) {
    try {
      await api.delete(`/history/${id}`);
      if (detail?._id === id) setDetail(null);
      refresh();
    } catch (err) {
      setMsg(apiError(err));
    }
  }

  async function clearAll() {
    if (!window.confirm('Delete ALL history records? This cannot be undone.')) return;
    try {
      await api.delete('/history', { headers: { 'X-Confirm': 'yes' } });
      refresh();
    } catch (err) {
      setMsg(apiError(err));
    }
  }

  const pages = Math.max(Math.ceil(total / 20), 1);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} aria-label="Request history">
        <div className="drawer-head">
          <h2>History <span className="count">{total}</span></h2>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Close history">✕</button>
        </div>

        <div className="history-filters">
          <label className="sr-only" htmlFor="h-search">Search history by URL</label>
          <input id="h-search" type="search" placeholder="Search URL…" value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <label className="sr-only" htmlFor="h-method">Filter by method</label>
          <select id="h-method" value={method}
            onChange={(e) => { setMethod(e.target.value); setPage(1); }}>
            <option value="">All methods</option>
            {['GET', 'POST', 'PUT', 'DELETE'].map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        {msg && <p className="form-error">{msg}</p>}

        {detail && (
          <div className="history-detail card">
            <div className="viewer-meta">
              <span className={`method-tag method-${detail.method.toLowerCase()}`}>{detail.method}</span>
              <span className={`badge ${statusClass(detail.status)}`}>{detail.status || 'FAILED'}</span>
              <span className="meta-item">{detail.durationMs} ms</span>
            </div>
            <p className="mono detail-url">{detail.url}</p>
            {detail.error && <p className="form-error">{detail.error}</p>}
            <pre className="json-view mono">
              {typeof detail.responseBody === 'string'
                ? detail.responseBody
                : JSON.stringify(detail.responseBody, null, 2) || '—'}
            </pre>
            <button className="btn btn-ghost" onClick={() => setDetail(null)}>Close detail</button>
          </div>
        )}

        <ul className="history-list">
          {loading && <li className="empty-note">Loading…</li>}
          {!loading && items.length === 0 && (
            <li className="empty-note">Nothing here yet. Every request you send is recorded.</li>
          )}
          {items.map((h) => (
            <li key={h._id} className="history-row">
              <button className="history-open" onClick={() => view(h._id)}>
                <span className={`method-tag method-${h.method.toLowerCase()}`}>{h.method}</span>
                <span className="h-url" title={h.url}>{h.url}</span>
                <span className={`badge sm ${statusClass(h.status)}`}>{h.status || 'ERR'}</span>
              </button>
              <span className="col-actions">
                <button className="btn btn-ghost mini" onClick={() => replay(h._id)} aria-label="Replay">↻</button>
                <button className="btn btn-ghost mini" onClick={() => remove(h._id)} aria-label="Delete">✕</button>
              </span>
            </li>
          ))}
        </ul>

        <div className="drawer-foot">
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
          <span>Page {page} / {pages}</span>
          <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next →</button>
          <button className="btn btn-danger" onClick={clearAll}>Clear all</button>
        </div>
      </aside>
    </div>
  );
}
