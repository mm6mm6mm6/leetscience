const mongoose = require('mongoose');
const toJSON = require('./toJSON');

// Сообщение чата рецензентов: хранится, чтобы новые участники видели историю
const messageSchema = new mongoose.Schema({
  room: { type: String, default: 'general', index: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, trim: true, maxlength: 500 }
}, { timestamps: true, collection: 'messages' });

messageSchema.index({ room: 1, createdAt: -1 });

toJSON(messageSchema);

module.exports = mongoose.model('Message', messageSchema);
