import { useEffect, useRef, useState } from 'react';
import api, { apiError } from '../services/api';
import KeyValueEditor from './KeyValueEditor';

const METHODS = ['GET', 'POST', 'PUT', 'DELETE'];
const hasBodyMethod = (m) => m === 'POST' || m === 'PUT';

export default function RequestBuilder({ draft, onExecuted, collections }) {
  const [method, setMethod] = useState('GET');
  const [url, setUrl] = useState('');
  const [rows, setRows] = useState([]);
  const [bodyText, setBodyText] = useState('');
  const [tab, setTab] = useState('headers');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [saveName, setSaveName] = useState('');
  const [saveCol, setSaveCol] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const urlRef = useRef(null);

  // Load a request opened from a collection or history.
  useEffect(() => {
    if (!draft) return;
    setMethod(draft.method);
    setUrl(draft.url);
    setRows(Object.entries(draft.headers || {}).map(([key, value]) => ({ key, value, enabled: true })));
    setBodyText(draft.body ? JSON.stringify(draft.body, null, 2) : '');
    setError('');
    setTab(draft.body ? 'body' : 'headers');
  }, [draft]);

  function headersObject() {
    return Object.fromEntries(
      rows.filter((r) => r.enabled !== false && r.key.trim()).map((r) => [r.key.trim(), r.value])
    );
  }

  function bodyValue() {
    if (!hasBodyMethod(method) || !bodyText.trim()) return null;
    return JSON.parse(bodyText); // caller catches SyntaxError
  }

  async function send() {
    setError('');
    let body = null;
    try {
      body = bodyValue();
    } catch {
      setError('Body is not valid JSON. Fix it or switch tabs to send without a body.');
      setTab('body');
      return;
    }
    if (!url.trim()) {
      setError('Enter a URL first.');
      urlRef.current?.focus();
      return;
    }
    setSending(true);
    try {
      const res = await api.post('/execute', { method, url: url.trim(), headers: headersObject(), body });
      onExecuted(res.data.data);
    } catch (err) {
      setError(apiError(err, 'Request failed'));
      onExecuted(null, err?.response?.data?.error);
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !sending) send();
  }

  async function saveRequest(e) {
    e.preventDefault();
    setSaveMsg('');
    if (!saveCol || !saveName.trim()) return setSaveMsg('Pick a collection and give the request a name.');
    let body = null;
    try { body = bodyValue(); } catch { return setSaveMsg('Body is not valid JSON.'); }
    try {
      await api.post(`/collections/${saveCol}/requests`, {
        name: saveName.trim(), method, url: url.trim(), headers: headersObject(), body,
      });
      setSaveMsg('Saved to collection.');
    } catch (err) {
      setSaveMsg(apiError(err, 'Could not save'));
    }
  }

  return (
    <section className="card builder" onKeyDown={onKeyDown}>
      <div className="builder-bar">
        <label className="sr-only" htmlFor="method">Method</label>
        <select id="method" className={`method method-${method.toLowerCase()}`}
          value={method} onChange={(e) => setMethod(e.target.value)}>
          {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input
          ref={urlRef} id="url" className="url-input mono" placeholder="https://api.example.com/v1/resource"
          value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} aria-label="Request URL"
        />
        <button className="btn btn-primary" onClick={send} disabled={sending}>
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
      <p className="hint">Ctrl+Enter sends. Requests run on the ReqFlow server, so CORS never blocks them.</p>
      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'headers'} className={tab === 'headers' ? 'tab active' : 'tab'}
          onClick={() => setTab('headers')}>Headers{rows.length ? ` (${rows.length})` : ''}</button>
        <button role="tab" aria-selected={tab === 'body'} className={tab === 'body' ? 'tab active' : 'tab'}
          onClick={() => setTab('body')}>Body</button>
      </div>

      {tab === 'headers' ? (
        <KeyValueEditor rows={rows} onChange={setRows} />
      ) : hasBodyMethod(method) ? (
        <>
          <label className="sr-only" htmlFor="body">JSON body</label>
          <textarea id="body" className="body-input mono" spellCheck={false}
            placeholder='{ "key": "value" }' value={bodyText}
            onChange={(e) => setBodyText(e.target.value)} />
        </>
      ) : (
        <p className="empty-note">A body is only sent with POST or PUT.</p>
      )}

      <form className="save-row" onSubmit={saveRequest}>
        <label htmlFor="save-name">Save to:</label>
        <input id="save-name" type="text" placeholder="Request name" value={saveName}
          onChange={(e) => setSaveName(e.target.value)} />
        <label className="sr-only" htmlFor="save-col">Collection</label>
        <select id="save-col" value={saveCol} onChange={(e) => setSaveCol(e.target.value)}>
          <option value="">Choose collection…</option>
          {collections.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
        <button className="btn" type="submit">Save</button>
        {saveMsg && <span className="save-msg">{saveMsg}</span>}
      </form>
    </section>
  );
}
