const Paper = require('../models/Paper');
const Review = require('../models/Review');
const Issue = require('../models/Issue');
const User = require('../models/User');

const countBy = async (model, field) => {
  const rows = await model.aggregate([{ $group: { _id: `$${field}`, count: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((r) => [r._id, r.count]));
};

// Сводка для главной страницы: только открытые сведения
const summary = async (req, res) => {
  const [papers, issues, authors, reviews] = await Promise.all([
    Paper.countDocuments({ status: 'published' }),
    Issue.countDocuments({ status: 'published' }),
    Paper.distinct('owner', { status: 'published' }),
    Review.countDocuments()
  ]);
  res.json({ publishedPapers: papers, publishedIssues: issues, authors: authors.length, reviews });
};

// Панель администратора: работы по статусам, пользователи по ролям
const admin = async (req, res) => {
  const [papers, users, reviews, issues] = await Promise.all([
    countBy(Paper, 'status'),
    countBy(User, 'role'),
    Review.countDocuments(),
    countBy(Issue, 'status')
  ]);
  res.json({ papers, users, reviews, issues });
};

module.exports = { summary, admin };
