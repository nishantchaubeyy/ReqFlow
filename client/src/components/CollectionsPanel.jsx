import { useState } from 'react';
import api, { apiError } from '../services/api';
import useCollections from '../hooks/useCollections';

export default function CollectionsPanel({ onLoadRequest }) {
  const { collections, loading, error, refresh } = useCollections();
  const [open, setOpen] = useState({}); // collectionId -> requests array
  const [editing, setEditing] = useState(null); // { id, name }
  const [newName, setNewName] = useState('');
  const [busyMsg, setBusyMsg] = useState('');

  async function create(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await api.post('/collections', { name: newName.trim() });
      setNewName('');
      setBusyMsg('');
      refresh();
    } catch (err) {
      setBusyMsg(apiError(err));
    }
  }

  async function rename(e, id) {
    e.preventDefault();
    try {
      await api.put(`/collections/${id}`, { name: editing.name });
      setEditing(null);
      refresh();
    } catch (err) {
      setBusyMsg(apiError(err));
    }
  }

  async function removeCollection(id, name) {
    if (!window.confirm(`Delete collection "${name}" and all its saved requests?`)) return;
    try {
      await api.delete(`/collections/${id}`);
      setOpen((o) => ({ ...o, [id]: undefined }));
      refresh();
    } catch (err) {
      setBusyMsg(apiError(err));
    }
  }

  async function toggleOpen(col) {
    if (open[col._id]) return setOpen((o) => ({ ...o, [col._id]: undefined }));
    try {
      const res = await api.get(`/collections/${col._id}/requests`);
      setOpen((o) => ({ ...o, [col._id]: res.data.data.items }));
    } catch (err) {
      setBusyMsg(apiError(err));
    }
  }

  async function deleteRequest(colId, reqId) {
    try {
      await api.delete(`/requests/${reqId}`);
      setOpen((o) => ({ ...o, [colId]: (o[colId] || []).filter((r) => r._id !== reqId) }));
    } catch (err) {
      setBusyMsg(apiError(err));
    }
  }

  return (
    <div className="collections">
      <h2>Collections</h2>
      {busyMsg && <p className="form-error">{busyMsg}</p>}
      <form className="create-row" onSubmit={create}>
        <label className="sr-only" htmlFor="new-col">New collection name</label>
        <input id="new-col" type="text" placeholder="New collection" maxLength={80}
          value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button className="btn" type="submit">Add</button>
      </form>

      {loading && <p className="empty-note">Loading…</p>}
      {error && <p className="empty-note">{error}</p>}
      {!loading && collections.length === 0 && (
        <p className="empty-note">No collections yet. Create one above, then save requests from the builder.</p>
      )}

      <ul className="col-list">
        {collections.map((col) => (
          <li key={col._id} className="col-item">
            {editing?.id === col._id ? (
              <form onSubmit={(e) => rename(e, col._id)} className="rename-row">
                <label className="sr-only" htmlFor="rename-input">Collection name</label>
                <input id="rename-input" autoFocus value={editing.name} maxLength={80}
                  onChange={(e) => setEditing({ id: col._id, name: e.target.value })} />
                <button className="btn" type="submit">OK</button>
                <button className="btn btn-ghost" type="button" onClick={() => setEditing(null)}>Cancel</button>
              </form>
            ) : (
              <div className="col-head">
                <button className="col-name" onClick={() => toggleOpen(col)}
                  aria-expanded={!!open[col._id]}>
                  {open[col._id] ? '▾' : '▸'} {col.name}
                </button>
                <span className="col-actions">
                  <button className="btn btn-ghost mini" onClick={() => setEditing({ id: col._id, name: col.name })}
                    aria-label={`Rename ${col.name}`}>✎</button>
                  <button className="btn btn-ghost mini" onClick={() => removeCollection(col._id, col.name)}
                    aria-label={`Delete ${col.name}`}>🗑</button>
                </span>
              </div>
            )}
            {open[col._id] && (
              <ul className="req-list">
                {open[col._id].length === 0 && <li className="empty-note">No saved requests yet.</li>}
                {open[col._id].map((req) => (
                  <li key={req._id} className="req-item">
                    <button className="req-open" onClick={() => onLoadRequest(req)}>
                      <span className={`method-tag method-${req.method.toLowerCase()}`}>{req.method}</span>
                      <span className="req-name" title={req.url}>{req.name}</span>
                    </button>
                    <button className="btn btn-ghost mini" onClick={() => deleteRequest(col._id, req._id)}
                      aria-label={`Delete ${req.name}`}>✕</button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
