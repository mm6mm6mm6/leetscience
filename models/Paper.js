const mongoose = require('mongoose');
const toJSON = require('./toJSON');

// draft → submitted → under_review → accepted | rejected | revision; revision → submitted (новый раунд);
// accepted → published
const STATUSES = ['draft', 'submitted', 'under_review', 'revision', 'accepted', 'rejected', 'published'];

// Версия рукописи фиксируется при каждой подаче: рецензенты оценивают именно её
const versionSchema = new mongoose.Schema({
  number: { type: Number, required: true },
  title: String,
  abstract: String,
  body: String,
  authors: [String],
  keywords: [String],
  submittedAt: { type: Date, default: Date.now }
}, { _id: false });

const paperSchema = new mongoose.Schema({
  title: { type: String, required: [true, 'Укажите название работы'], trim: true, maxlength: 300 },
  abstract: { type: String, trim: true, maxlength: 5000, default: '' },
  authors: {
    type: [{ type: String, trim: true, maxlength: 100 }],
    validate: [(list) => list.length > 0, 'Укажите хотя бы одного автора']
  },
  keywords: [{ type: String, trim: true, lowercase: true, maxlength: 50 }],
  // Полный текст в Markdown с формулами LaTeX ($...$, $$...$$), таблицами, кодом и сносками
  body: { type: String, maxlength: 200000, default: '' },
  // Раунд рецензирования: растёт, когда автор подаёт исправленную версию
  round: { type: Number, default: 1, min: 1 },
  versions: { type: [versionSchema], default: [], select: false },
  pagesCount: { type: Number, min: 1, max: 1000, default: 1 },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: { type: String, enum: STATUSES, default: 'draft', index: true },
  decisionComment: { type: String, trim: true, maxlength: 2000, default: '' },
  issue: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', default: null, index: true },
  doi: { type: String, default: null },
  submittedAt: { type: Date, default: null },
  decidedAt: { type: Date, default: null },
  publishedAt: { type: Date, default: null }
}, { timestamps: true, collection: 'papers' });

paperSchema.index({ keywords: 1 });
paperSchema.index({ doi: 1 }, { unique: true, partialFilterExpression: { doi: { $type: 'string' } } });

toJSON(paperSchema);

module.exports = mongoose.model('Paper', paperSchema);
module.exports.STATUSES = STATUSES;
