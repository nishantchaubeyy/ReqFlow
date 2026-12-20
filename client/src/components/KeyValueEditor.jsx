// Editable header rows: key + value + remove, with an Add row button (FR-02).
export default function KeyValueEditor({ rows, onChange }) {
  function update(i, field, value) {
    const next = rows.map((r, idx) => (idx === i ? { ...r, [field]: value } : r));
    onChange(next);
  }

  function add() {
    if (rows.length >= 30) return;
    onChange([...rows, { key: '', value: '', enabled: true }]);
  }

  function remove(i) {
    onChange(rows.filter((_, idx) => idx !== i));
  }

  function toggle(i) {
    onChange(rows.map((r, idx) => (idx === i ? { ...r, enabled: !r.enabled } : r)));
  }

  return (
    <div className="kv-editor">
      {rows.length === 0 && (
        <p className="empty-note">No headers yet. Add Content-Type, Authorization or any custom header.</p>
      )}
      {rows.map((row, i) => (
        <div className="kv-row" key={i}>
          <input
            type="checkbox" checked={row.enabled !== false}
            onChange={() => toggle(i)} aria-label={`Enable header ${row.key || i + 1}`}
          />
          <input
            className="mono" type="text" placeholder="Header" list="known-headers"
            value={row.key} onChange={(e) => update(i, 'key', e.target.value)}
            aria-label={`Header name ${i + 1}`}
          />
          <input
            className="mono" type="text" placeholder="Value"
            value={row.value} onChange={(e) => update(i, 'value', e.target.value)}
            aria-label={`Header value ${i + 1}`}
          />
          <button type="button" className="btn btn-ghost icon-btn" onClick={() => remove(i)} aria-label="Remove header">
            ✕
          </button>
        </div>
      ))}
      <datalist id="known-headers">
        {['Accept', 'Authorization', 'Content-Type', 'User-Agent', 'X-Api-Key'].map((h) => (
          <option key={h} value={h} />
        ))}
      </datalist>
      <button type="button" className="btn btn-ghost" onClick={add} disabled={rows.length >= 30}>
        + Add header
      </button>
    </div>
  );
}
