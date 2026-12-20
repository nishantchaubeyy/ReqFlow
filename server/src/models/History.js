const mongoose = require('mongoose');
const { METHODS } = require('./Request');

const historySchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    method: { type: String, enum: METHODS, required: true },
    url: { type: String, required: true },
    requestHeaders: { type: Map, of: String, default: {} },
    requestBody: { type: mongoose.Schema.Types.Mixed, default: null },
    status: { type: Number, default: 0 }, // 0 = network error / timeout
    durationMs: { type: Number, default: 0 },
    sizeBytes: { type: Number, default: 0 },
    responseBody: { type: mongoose.Schema.Types.Mixed, default: null }, // stored up to 1 MB
    truncated: { type: Boolean, default: false },
    error: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

historySchema.index({ owner: 1, createdAt: -1 });
historySchema.index({ owner: 1, method: 1 });

historySchema.set('toJSON', {
  transform: (_doc, ret) => {
    if (ret.requestHeaders instanceof Map) ret.requestHeaders = Object.fromEntries(ret.requestHeaders);
    return ret;
  },
});

module.exports = mongoose.model('History', historySchema);
