import { useState } from 'react';

function statusClass(status) {
  if (!status) return 'err';
  if (status < 300) return 'ok';
  if (status < 400) return 'ok';
  if (status < 500) return 'warn';
  return 'err';
}

function formatSize(bytes) {
  if (bytes == null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function Pretty({ value }) {
  if (value === null || value === undefined || value === '') {
    return <p className="empty-note">Empty body.</p>;
  }
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return <pre className="json-view mono">{text}</pre>;
}

export default function ResponseViewer({ response, error }) {
  const [tab, setTab] = useState('body');

  if (error) {
    return (
      <section className="card viewer">
        <h2>Response</h2>
        <div className="error-panel" role="alert">
          <span className="badge err">{error.code || 'ERROR'}</span>
          <p>{error.message || 'The request failed.'}</p>
          {Array.isArray(error.details) && error.details.length > 0 && (
            <ul>
              {error.details.map((d, i) => <li key={i}>{d.field ? `${d.field}: ` : ''}{d.message}</li>)}
            </ul>
          )}
        </div>
      </section>
    );
  }

  if (!response) {
    return (
      <section className="card viewer">
        <h2>Response</h2>
        <p className="empty-note">Send a request to see status, time, size and the formatted body here.</p>
      </section>
    );
  }

  const cls = statusClass(response.status);
  return (
    <section className="card viewer">
      <div className="viewer-meta">
        <h2>Response</h2>
        <span className={`badge ${cls}`}>{response.status} {response.statusText}</span>
        <span className="meta-item">{response.timeMs} ms</span>
        <span className="meta-item">{formatSize(response.sizeBytes)}</span>
        {response.truncated && <span className="badge warn">truncated at 1 MB</span>}
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'body'} className={tab === 'body' ? 'tab active' : 'tab'}
          onClick={() => setTab('body')}>Body</button>
        <button role="tab" aria-selected={tab === 'headers'} className={tab === 'headers' ? 'tab active' : 'tab'}
          onClick={() => setTab('headers')}>Headers</button>
      </div>
      {tab === 'body' ? (
        <Pretty value={response.body} />
      ) : (
        <table className="headers-table">
          <thead><tr><th>Name</th><th>Value</th></tr></thead>
          <tbody>
            {Object.entries(response.headers || {}).map(([k, v]) => (
              <tr key={k}><td className="mono">{k}</td><td className="mono">{String(v)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
