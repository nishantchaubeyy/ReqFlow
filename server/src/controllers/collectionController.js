const Collection = require('../models/Collection');
const SavedRequest = require('../models/Request');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

async function findOwned(req) {
  const doc = await Collection.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Collection not found');
  if (doc.owner.toString() !== req.user._id.toString()) throw ApiError.forbidden('This collection belongs to another user');
  return doc;
}

const list = asyncHandler(async (req, res) => {
  const items = await Collection.find({ owner: req.user._id }).sort({ createdAt: -1 });
  res.json({ success: true, data: { items } });
});

const create = asyncHandler(async (req, res) => {
  const { name, description = '' } = req.body;
  const exists = await Collection.findOne({ owner: req.user._id, name });
  if (exists) throw ApiError.conflict('You already have a collection with this name');
  const doc = await Collection.create({ name, description, owner: req.user._id });
  res.status(201).json({ success: true, data: { collection: doc } });
});

const update = asyncHandler(async (req, res) => {
  const doc = await findOwned(req);
  if (req.body.name !== undefined) doc.name = req.body.name;
  if (req.body.description !== undefined) doc.description = req.body.description;
  await doc.save();
  res.json({ success: true, data: { collection: doc } });
});

// Delete collection and its saved requests (TC-14).
const remove = asyncHandler(async (req, res) => {
  const doc = await findOwned(req);
  await SavedRequest.deleteMany({ collection: doc._id });
  await doc.deleteOne();
  res.json({ success: true, data: { deleted: true } });
});

const listRequests = asyncHandler(async (req, res) => {
  await findOwned(req); // ownership check
  const items = await SavedRequest.find({ collection: req.params.id }).sort({ createdAt: 1 });
  res.json({ success: true, data: { items } });
});

const saveRequest = asyncHandler(async (req, res) => {
  await findOwned(req); // ownership check
  const { name, method, url, headers = {}, body = null } = req.body;
  const doc = await SavedRequest.create({
    collection: req.params.id,
    owner: req.user._id,
    name, method, url,
    headers: new Map(Object.entries(headers)),
    body,
  });
  res.status(201).json({ success: true, data: { request: doc } });
});

module.exports = { list, create, update, remove, listRequests, saveRequest };
