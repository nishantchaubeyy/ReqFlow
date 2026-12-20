const mongoose = require('mongoose');

const METHODS = ['GET', 'POST', 'PUT', 'DELETE'];

const requestSchema = new mongoose.Schema(
  {
    collection: { type: mongoose.Schema.Types.ObjectId, ref: 'Collection', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    method: { type: String, enum: METHODS, required: true },
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    headers: {
      type: Map,
      of: String,
      default: {},
      // max 30 entries, name <= 100, value <= 500 (PDF §17.3)
      validate: {
        validator: (v) => {
          const entries = v instanceof Map ? [...v.entries()] : Object.entries(v || {});
          if (entries.length > 30) return false;
          return entries.every(([k, val]) => k.length <= 100 && String(val).length <= 500);
        },
        message: 'Headers exceed the allowed count or length',
      },
    },
    body: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true, versionKey: false }
);

// Serialise header Maps as plain objects in API responses.
requestSchema.set('toJSON', {
  transform: (_doc, ret) => {
    if (ret.headers instanceof Map) ret.headers = Object.fromEntries(ret.headers);
    return ret;
  },
});

module.exports = mongoose.model('Request', requestSchema);
module.exports.METHODS = METHODS;
