const SavedRequest = require('../models/Request');
const Collection = require('../models/Collection');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

async function findOwned(req) {
  const doc = await SavedRequest.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Saved request not found');
  if (doc.owner.toString() !== req.user._id.toString()) throw ApiError.forbidden('This request belongs to another user');
  return doc;
}

const update = asyncHandler(async (req, res) => {
  const doc = await findOwned(req);
  const { name, method, url, headers, body, collection } = req.body;

  if (name !== undefined) doc.name = name;
  if (method !== undefined) doc.method = method;
  if (url !== undefined) doc.url = url;
  if (body !== undefined) doc.body = body;
  if (headers !== undefined) doc.headers = new Map(Object.entries(headers));
  if (collection !== undefined && collection !== doc.collection.toString()) {
    const target = await Collection.findById(collection);
    if (!target || target.owner.toString() !== req.user._id.toString()) {
      throw ApiError.notFound('Target collection not found');
    }
    doc.collection = collection;
  }

  await doc.save();
  res.json({ success: true, data: { request: doc } });
});

const remove = asyncHandler(async (req, res) => {
  const doc = await findOwned(req);
  await doc.deleteOne();
  res.json({ success: true, data: { deleted: true } });
});

module.exports = { update, remove };
