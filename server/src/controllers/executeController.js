const { runAttempt } = require('../services/executeRequest');
const { maskHeaders } = require('../utils/sanitize');
const History = require('../models/History');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function historyBase({ method, url, headers = {}, body }) {
  return {
    owner: null, // filled by caller
    method,
    url,
    requestHeaders: maskHeaders(headers),
    requestBody: body ?? null,
  };
}

// POST /api/execute — run one HTTP call, log it to history either way (§14, §18).
const execute = asyncHandler(async (req, res) => {
  const { method, url, headers = {}, body, timeoutMs } = req.body;

  if (typeof url !== 'string' || !url.trim()) throw ApiError.invalidUrl('URL is required');
  try {
    // Fail fast on malformed URL / bad scheme before any DNS work.
    new URL(url);
    if (!/^https?:\/\//i.test(url)) throw ApiError.invalidUrl('URL must start with http:// or https://');
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw ApiError.invalidUrl('URL must be a valid absolute URL');
  }
  if (body !== undefined && body !== null && typeof body === 'string') {
    throw ApiError.invalidJson('Body must be a JSON value, not a raw string');
  }

  try {
    const result = await runAttempt(url, method, headers, body, timeoutMs);
    await History.create({
      ...historyBase({ method, url, headers, body }),
      owner: req.user._id,
      status: result.status,
      durationMs: result.timeMs,
      sizeBytes: result.sizeBytes,
      responseBody: result.body,
      truncated: result.truncated,
    });
    const { finalUrl, ...payload } = result;
    res.json({ success: true, data: payload });
  } catch (err) {
    if (!(err instanceof ApiError) || err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT') {
      await History.create({
        ...historyBase({ method, url, headers, body }),
        owner: req.user._id,
        status: 0,
        error: err.message || 'Request failed',
      }).catch(() => {});
    }
    throw err;
  }
});

module.exports = { execute };
