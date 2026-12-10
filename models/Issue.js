const mongoose = require('mongoose');
const toJSON = require('./toJSON');

// Выпуск журнала: в него публикуются принятые работы, номер выпуска входит в DOI
const issueSchema = new mongoose.Schema({
  year: { type: Number, required: true, min: 2000, max: 2100 },
  volume: { type: Number, required: true, min: 1 },
  number: { type: Number, required: true, min: 1 },
  title: { type: String, required: [true, 'Укажите название выпуска'], trim: true, maxlength: 200 },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  status: { type: String, enum: ['open', 'published'], default: 'open' },
  publishedAt: { type: Date, default: null }
}, { timestamps: true, collection: 'issues' });

issueSchema.index({ year: 1, volume: 1, number: 1 }, { unique: true });

toJSON(issueSchema);

module.exports = mongoose.model('Issue', issueSchema);
