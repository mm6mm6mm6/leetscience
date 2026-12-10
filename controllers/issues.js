const Issue = require('../models/Issue');
const Paper = require('../models/Paper');
const { notFound, conflict } = require('../utils/httpError');

const list = async (req, res) => {
  const { status, year } = req.valid.query;
  const filter = {};
  if (status) filter.status = status;
  if (year) filter.year = year;
  const issues = await Issue.find(filter).sort({ year: -1, volume: -1, number: -1 });
  const counts = await Paper.aggregate([
    { $match: { issue: { $in: issues.map((i) => i._id) } } },
    { $group: { _id: '$issue', count: { $sum: 1 } } }
  ]);
  const byIssue = Object.fromEntries(counts.map((c) => [c._id.toString(), c.count]));
  res.json(issues.map((issue) => ({ ...issue.toJSON(), papersCount: byIssue[issue.id] ?? 0 })));
};

const load = async (id) => {
  const issue = await Issue.findById(id);
  if (!issue) throw notFound('Выпуск не найден');
  return issue;
};

const getOne = async (req, res) => {
  const issue = await load(req.valid.params.id);
  const papers = await Paper.find({ issue: issue._id, status: 'published' })
    .sort({ doi: 1 })
    .select('title authors keywords doi pagesCount publishedAt');
  res.json({ ...issue.toJSON(), papers });
};

const create = async (req, res) => {
  res.status(201).json(await Issue.create(req.valid.body));
};

const update = async (req, res) => {
  const issue = await load(req.valid.params.id);
  const changes = req.valid.body;
  // Год, том и номер входят в DOI уже опубликованных работ
  const numbering = ['year', 'volume', 'number'].some((f) => f in changes && changes[f] !== issue[f]);
  if (numbering && (await Paper.exists({ issue: issue._id }))) {
    throw conflict('В выпуске есть работы с DOI, менять год, том и номер нельзя');
  }
  Object.assign(issue, changes);
  await issue.save();
  res.json(issue);
};

const remove = async (req, res) => {
  const issue = await load(req.valid.params.id);
  if (await Paper.exists({ issue: issue._id })) throw conflict('В выпуске есть работы, удалить его нельзя');
  await issue.deleteOne();
  res.json({ message: 'Выпуск удалён', id: issue.id });
};

const publish = async (req, res) => {
  const issue = await load(req.valid.params.id);
  if (issue.status === 'published') throw conflict('Выпуск уже вышел');
  if (!(await Paper.exists({ issue: issue._id }))) throw conflict('В выпуске нет ни одной работы');
  issue.status = 'published';
  issue.publishedAt = new Date();
  await issue.save();
  res.json(issue);
};

module.exports = { list, getOne, create, update, remove, publish };
