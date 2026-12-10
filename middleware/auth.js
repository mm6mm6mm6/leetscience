const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret, jwtExpiresIn } = require('../config');
const { unauthorized, forbidden } = require('../utils/httpError');

const signToken = (user) =>
  jwt.sign({ id: user.id, email: user.email, name: user.name, role: user.role }, jwtSecret, { expiresIn: jwtExpiresIn });

const readToken = (req) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  return scheme === 'Bearer' && token ? token : null;
};

// Пользователь берётся из базы, а не только из токена: удалённый пользователь
// или пользователь со сменённой ролью не работает со старыми правами
const loadUser = async (token) => {
  let payload;
  try {
    payload = jwt.verify(token, jwtSecret);
  } catch {
    throw unauthorized('Токен недействителен или истёк');
  }
  const user = await User.findById(payload.id);
  if (!user) throw unauthorized('Пользователь из токена не найден');
  return user;
};

const authenticate = async (req, res, next) => {
  const token = readToken(req);
  if (!token) throw unauthorized();
  req.user = await loadUser(token);
  next();
};

// Для открытых маршрутов, где вошедший пользователь видит больше, чем гость
const optionalAuth = async (req, res, next) => {
  const token = readToken(req);
  req.user = token ? await loadUser(token) : null;
  next();
};

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw forbidden();
  next();
};

module.exports = { signToken, authenticate, optionalAuth, requireRole, loadUser };
