// Masks sensitive header values before anything is stored in history.
const SENSITIVE = ['authorization', 'cookie', 'set-cookie', 'proxy-authorization', 'x-api-key', 'apikey'];

function maskValue(value) {
  const s = String(value);
  if (s.length <= 4) return '****';
  return `${s.slice(0, 3)}****${s.slice(-2)}`;
}

function maskHeaders(headers = {}) {
  const out = {};
  for (const [key, value] of Object.entries(headers)) {
    out[key] = SENSITIVE.includes(key.toLowerCase()) ? maskValue(value) : value;
  }
  return out;
}

module.exports = { maskHeaders, SENSITIVE };
