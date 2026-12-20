const History = require('../models/History');
const { runAttempt } = require('../services/executeRequest');
const { maskHeaders } = require('../utils/sanitize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

async function findOwned(req) {
  const doc = await History.findById(req.params.id);
  if (!doc) throw ApiError.notFound('History record not found');
  if (doc.owner.toString() !== req.user._id.toString()) throw ApiError.forbidden('This record belongs to another user');
  return doc;
}

// GET /api/history?page&limit&method&search — newest first, paged (§18).
const list = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const { method, search } = req.query;

  const filter = { owner: req.user._id };
  if (method) {
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) {
      throw ApiError.validation('method must be GET, POST, PUT or DELETE');
    }
    filter.method = method;
  }
  if (search) filter.url = { $regex: String(search).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };

  // List view drops the stored bodies to keep responses small.
  const [items, total] = await Promise.all([
    History.find(filter)
      .select('-responseBody')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    History.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total } });
});

const view = asyncHandler(async (req, res) => {
  const doc = await findOwned(req);
  res.json({ success: true, data: { record: doc } });
});

// POST /api/history/:id/replay — re-run the stored call, record a new entry.
const replay = asyncHandler(async (req, res) => {
  const doc = await findOwned(req);
  const headers = Object.fromEntries(doc.requestHeaders instanceof Map ? doc.requestHeaders : Object.entries(doc.requestHeaders || {}));
  // Masked values must not be replayed; only Content-Type style headers survive meaningfully.
  const cleanHeaders = Object.fromEntries(Object.entries(headers).filter(([k]) => !/^authorization|cookie/i.test(k)));

  try {
    const result = await runAttempt(doc.url, doc.method, cleanHeaders, doc.requestBody);
    await History.create({
      owner: req.user._id,
      method: doc.method,
      url: doc.url,
      requestHeaders: maskHeaders(cleanHeaders),
      requestBody: doc.requestBody ?? null,
      status: result.status,
      durationMs: result.timeMs,
      sizeBytes: result.sizeBytes,
      responseBody: result.body,
      truncated: result.truncated,
    });
    const { finalUrl, ...payload } = result;
    res.json({ success: true, data: payload });
  } catch (err) {
    if (err instanceof ApiError && ['FORBIDDEN', 'INVALID_URL', 'INVALID_JSON'].includes(err.code)) throw err;
    await History.create({
      owner: req.user._id, method: doc.method, url: doc.url,
      requestHeaders: maskHeaders(cleanHeaders), requestBody: doc.requestBody ?? null,
      status: 0, error: err.message || 'Request failed',
    }).catch(() => {});
    throw err.code ? err : ApiError.network(err.message || 'Could not reach the target');
  }
});

const remove = asyncHandler(async (req, res) => {
  const doc = await findOwned(req);
  await doc.deleteOne();
  res.json({ success: true, data: { deleted: true } });
});

// DELETE /api/history — needs X-Confirm: yes header (§18).
const clearAll = asyncHandler(async (req, res) => {
  if (req.headers['x-confirm'] !== 'yes') {
    throw ApiError.validation('Add header X-Confirm: yes to clear all history');
  }
  const r = await History.deleteMany({ owner: req.user._id });
  res.json({ success: true, data: { deleted: r.deletedCount } });
});

module.exports = { list, view, replay, remove, clearAll };
