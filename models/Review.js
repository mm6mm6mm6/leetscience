const mongoose = require('mongoose');
const toJSON = require('./toJSON');

const VERDICTS = ['accept', 'minor', 'major', 'reject'];

const reviewSchema = new mongoose.Schema({
  paper: { type: mongoose.Schema.Types.ObjectId, ref: 'Paper', required: true, index: true },
  reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  score: { type: Number, required: true, min: 1, max: 10 },
  verdict: { type: String, enum: VERDICTS, required: true },
  comment: { type: String, required: true, trim: true, minlength: 10, maxlength: 5000 },
  // Раунд рецензирования: рецензия относится к версии рукописи с тем же номером
  round: { type: Number, default: 1, min: 1 }
}, { timestamps: true, collection: 'reviews' });

// Один рецензент пишет на работу одну рецензию в каждом раунде
reviewSchema.index({ paper: 1, reviewer: 1, round: 1 }, { unique: true });

toJSON(reviewSchema);

module.exports = mongoose.model('Review', reviewSchema);
module.exports.VERDICTS = VERDICTS;
