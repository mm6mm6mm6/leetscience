const crypto = require('crypto');
const User = require('../models/User');
const { demoKey, demoEmails } = require('../config');
const { signToken } = require('../middleware/auth');
const { unauthorized, conflict, badRequest, notFound } = require('../utils/httpError');

const register = async (req, res) => {
  const { password, ...data } = req.valid.body;
  if (await User.exists({ email: data.email })) throw conflict('Пользователь с таким email уже зарегистрирован');

  const user = new User(data);
  await user.setPassword(password);
  await user.save();
  res.status(201).json({ token: signToken(user), user });
};

const login = async (req, res) => {
  const { email, password } = req.valid.body;
  const user = await User.findOne({ email });
  // Одинаковый ответ для неизвестного email и неверного пароля
  if (!user || !(await user.checkPassword(password))) throw unauthorized('Неверный email или пароль');
  res.json({ token: signToken(user), user });
};

// Сравнение ключа за постоянное время: по времени ответа ключ не подобрать
const digest = (text) => crypto.createHash('sha256').update(String(text)).digest();
const validDemoKey = (key) => Boolean(demoKey) && crypto.timingSafeEqual(digest(key), digest(demoKey));

// Вход в тестовый аккаунт по секретному ключу, без пароля. С неверным ключом, выключенным входом
// или чужим email ответ как у несуществующего маршрута, чтобы не выдавать, что вход вообще есть
const demo = async (req, res) => {
  const { key, email } = req.valid.body;
  if (!validDemoKey(key) || !demoEmails.includes(email)) throw notFound('Маршрут не найден');
  const user = await User.findOne({ email });
  if (!user) throw notFound('Маршрут не найден');
  res.json({ token: signToken(user), user });
};

const getMe = (req, res) => {
  res.json(req.user);
};

const updateMe = async (req, res) => {
  const { password, currentPassword, ...data } = req.valid.body;
  if (password) {
    if (!(await req.user.checkPassword(currentPassword))) throw badRequest('Текущий пароль указан неверно');
    await req.user.setPassword(password);
  }
  Object.assign(req.user, data);
  await req.user.save();
  res.json(req.user);
};

module.exports = { register, login, demo, getMe, updateMe };
