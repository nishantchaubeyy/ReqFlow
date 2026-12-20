// Server-side HTTP sending with SSRF guard, timeout and 1 MB cap (PDF §14, §19.3).
const http = require('node:http');
const https = require('node:https');
const axios = require('axios');
const { checkUrlShape, assertSafeHost, safeLookup } = require('./urlGuard');
const ApiError = require('../utils/ApiError');

const DEFAULT_TIMEOUT_MS = 10000;
const MAX_TIMEOUT_MS = 30000;
const MAX_SIZE_BYTES = 1024 * 1024; // 1 MB
const MAX_REDIRECTS = 3;
const REDIRECT_CODES = [301, 302, 303, 307, 308];

// Custom lookup re-checks IPs at connection time (anti DNS-rebinding).
const httpAgent = new http.Agent({ lookup: safeLookup });
const httpsAgent = new https.Agent({ lookup: safeLookup });

function isJsonType(contentType = '') {
  return /json/i.test(contentType);
}

function parseBody(buffer, contentType) {
  const text = buffer.toString('utf8');
  if (isJsonType(contentType)) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  try {
    return JSON.parse(text); // some APIs return JSON without the header
  } catch {
    return text;
  }
}

// Guard each hop, follow up to 3 redirects, re-checking every new target (PDF §19.2 step 5).
async function runAttempt(rawUrl, method, headers = {}, body, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const timeout = Math.min(Math.max(Number(timeoutMs) || DEFAULT_TIMEOUT_MS, 1000), MAX_TIMEOUT_MS);
  let current = rawUrl;
  let currentMethod = method;
  let currentBody = body;
  let redirected = 0;

  for (;;) {
    const parsed = checkUrlShape(current); // throws INVALID_URL
    await assertSafeHost(parsed.hostname); // throws FORBIDDEN / NETWORK_ERROR

    const started = Date.now();
    let res;
    try {
      res = await axios({
        method: currentMethod.toLowerCase(),
        url: current,
        headers: { ...headers, Accept: '*/*' },
        data: currentMethod === 'GET' || currentMethod === 'DELETE' ? undefined : currentBody,
        timeout,
        maxRedirects: 0,
        validateStatus: () => true,
        responseType: 'arraybuffer',
        httpAgent,
        httpsAgent,
      });
    } catch (err) {
      if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') throw ApiError.timeout();
      if (err.code === 'FORBIDDEN') throw ApiError.forbidden(err.message);
      if (err.code === 'INVALID_URL') throw ApiError.invalidUrl(err.message);
      throw ApiError.network(`Network failure: ${err.message}`);
    }
    const timeMs = Date.now() - started;

    const location = res.headers.location;
    if (REDIRECT_CODES.includes(res.status) && location) {
      if (redirected >= MAX_REDIRECTS) throw ApiError.forbidden('Too many redirects');
      redirected += 1;
      current = new URL(location, current).toString();
      if (res.status === 303) {
        currentMethod = 'GET';
        currentBody = undefined;
      }
      continue;
    }

    // Cap the body at 1 MB and flag it (NFR-03).
    const full = Buffer.isBuffer(res.data) ? res.data : Buffer.from(res.data || '');
    const sizeBytes = full.length;
    const truncated = sizeBytes > MAX_SIZE_BYTES;
    const capped = truncated ? full.subarray(0, MAX_SIZE_BYTES) : full;
    const contentType = res.headers['content-type'] || '';

    // Strip hop-by-hop noise from the returned headers.
    const outHeaders = {};
    for (const [k, v] of Object.entries(res.headers)) {
      if (!['set-cookie'].includes(k.toLowerCase())) outHeaders[k] = Array.isArray(v) ? v.join(', ') : v;
    }

    return {
      status: res.status,
      statusText: res.statusText || '',
      headers: outHeaders,
      body: sizeBytes === 0 ? null : parseBody(capped, contentType),
      timeMs,
      sizeBytes,
      truncated,
      finalUrl: current,
    };
  }
}

module.exports = { runAttempt, DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS, MAX_SIZE_BYTES };
