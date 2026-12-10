const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const toJSON = require('./toJSON');

const ROLES = ['author', 'reviewer', 'admin'];

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: [true, 'Укажите email'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Некорректный email']
  },
  name: { type: String, required: [true, 'Укажите имя'], trim: true, maxlength: 100 },
  affiliation: { type: String, trim: true, maxlength: 200, default: '' },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ROLES, default: 'author' }
}, { timestamps: true, collection: 'users' });

userSchema.methods.checkPassword = function (password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.methods.setPassword = async function (password) {
  this.passwordHash = await bcrypt.hash(password, 10);
};

toJSON(userSchema, { hide: ['passwordHash'] });

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
