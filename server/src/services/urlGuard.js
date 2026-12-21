// Single place for SSRF rules (PDF §19.2). Tested alone in tests/urlGuard.test.js.
const dns = require('node:dns').promises;
const net = require('node:net');

function ipBlocklisted(ip) {
  const kind = net.isIP(ip);
  if (!kind) return true; // not an IP at all -> block
  if (kind === 4) return ipv4Blocklisted(ip);
  return ipv6Blocklisted(ip);
}

function ipv4Blocklisted(ip) {
  const p = ip.split('.').map(Number);
  if (p.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  if (a === 0 || a === 10 || a === 127) return true; // "this", private, loopback
  if (a === 169 && b === 254) return true; // link-local incl. cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast + reserved
  return false;
}

function ipv6Blocklisted(ip) {
  const lower = ip.toLowerCase().split('%')[0];
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique-local fc00::/7
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true; // link-local
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return ipv4Blocklisted(mapped[1]);
  const hex = lower.replace(/[^0-9a-f:]/g, '');
  if (/^f[4-9a-f]/.test(hex)) return true; // rest of fc00::/7
  return false;
}

// Step 1 + 2: structural checks, no network. Returns parsed URL or throws Error with .code.
function checkUrlShape(rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    const err = new Error('URL must be a valid absolute URL');
    err.code = 'INVALID_URL';
    throw err;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    const err = new Error('URL must start with http:// or https://');
    err.code = 'INVALID_URL';
    throw err;
  }
  if (url.username || url.password) {
    const err = new Error('URLs with embedded credentials are not allowed');
    err.code = 'INVALID_URL';
    throw err;
  }
  return url;
}

// Steps 3 + 4: resolve hostname and check every returned IP.
async function assertSafeHost(hostname) {
  let records;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    const err = new Error(`Could not resolve host: ${hostname}`);
    err.code = 'NETWORK_ERROR';
    throw err;
  }
  if (!records.length) {
    const err = new Error(`Could not resolve host: ${hostname}`);
    err.code = 'NETWORK_ERROR';
    throw err;
  }
  for (const r of records) {
    if (ipBlocklisted(r.address)) {
      const err = new Error('Target host resolves to a blocked (private or internal) address');
      err.code = 'FORBIDDEN';
      throw err;
    }
  }
  return records;
}

// Custom DNS lookup used by the HTTP agents: re-checks IPs at connection time (anti DNS-rebinding).
// Node calls custom lookups as lookup(hostname, options, callback) (PDF §19.2).
function safeLookup(hostname, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  // dns here is the promises API: await it, the callback arg is Node's, not ours.
  dns.lookup(hostname, { all: true, verbatim: true })
    .then((records) => {
      const list = Array.isArray(records) ? records : [records];
      const safe = list.filter((r) => !ipBlocklisted(r.address));
      if (!safe.length) {
        const e = new Error('Target host resolves to a blocked (private or internal) address');
        e.code = 'FORBIDDEN';
        return callback(e);
      }
      if (options && options.all) return callback(null, safe);
      const pick = safe[0];
      callback(null, pick.address, net.isIP(pick.address));
    })
    .catch((err) => callback(err));
}

// Full guard used before each outgoing attempt (including each redirect hop).
async function guardUrl(rawUrl) {
  const url = checkUrlShape(rawUrl);
  await assertSafeHost(url.hostname);
  return url;
}

module.exports = { ipBlocklisted, checkUrlShape, assertSafeHost, safeLookup, guardUrl };
