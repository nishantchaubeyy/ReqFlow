const mongoose = require('mongoose');

const collectionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    description: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true, versionKey: false }
);

collectionSchema.index({ owner: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Collection', collectionSchema);
