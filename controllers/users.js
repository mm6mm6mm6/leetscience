const User = require('../models/User');
const Paper = require('../models/Paper');
const Review = require('../models/Review');
const Message = require('../models/Message');
const { escapeRegex, paginate } = require('../utils/query');
const { notFound, conflict, badRequest } = require('../utils/httpError');

const list = async (req, res) => {
  const { role, search, page, limit } = req.valid.query;
  const filter = {};
  if (role) filter.role = role;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }];
  }
  res.json(await paginate(User, filter, { page, limit, sort: { createdAt: 1 } }));
};

const getOne = async (req, res) => {
  const user = await User.findById(req.valid.params.id);
  if (!user) throw notFound('Пользователь не найден');
  const [papers, reviews] = await Promise.all([
    Paper.countDocuments({ owner: user._id }),
    Review.countDocuments({ reviewer: user._id })
  ]);
  res.json({ ...user.toJSON(), stats: { papers, reviews } });
};

const update = async (req, res) => {
  const { id } = req.valid.params;
  const changes = req.valid.body;
  // Администратор не может сам себя лишить прав и потерять доступ к панели
  if (id === req.user.id && changes.role && changes.role !== 'admin') {
    throw badRequest('Нельзя снять роль администратора с самого себя');
  }
  const user = await User.findByIdAndUpdate(id, changes, { returnDocument: 'after', runValidators: true });
  if (!user) throw notFound('Пользователь не найден');
  res.json(user);
};

const remove = async (req, res) => {
  const { id } = req.valid.params;
  if (id === req.user.id) throw badRequest('Нельзя удалить свою учётную запись');
  const user = await User.findById(id);
  if (!user) throw notFound('Пользователь не найден');

  const [papers, reviews] = await Promise.all([
    Paper.exists({ owner: user._id }),
    Review.exists({ reviewer: user._id })
  ]);
  if (papers || reviews) {
    throw conflict('У пользователя есть работы или рецензии. Смените ему роль вместо удаления');
  }
  await Message.deleteMany({ author: user._id });
  await user.deleteOne();
  res.json({ message: 'Пользователь удалён', id });
};

module.exports = { list, getOne, update, remove };
