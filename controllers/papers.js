const mongoose = require('mongoose');
const Paper = require('../models/Paper');
const Review = require('../models/Review');
const Issue = require('../models/Issue');
const { doiPrefix } = require('../config');
const { escapeRegex, paginate } = require('../utils/query');
const { notFound, forbidden, conflict } = require('../utils/httpError');

const POPULATE = [
  { path: 'owner', select: 'name email affiliation' },
  { path: 'issue', select: 'year volume number title status' }
];
const SORT = { new: { createdAt: -1 }, old: { createdAt: 1 }, title: { title: 1 } };
const IN_REVIEW = ['submitted', 'under_review'];

// Какие работы видит пользователь: гость – только опубликованные, автор – ещё свои,
// рецензент – ещё поданные на рецензию и те, на которые писал рецензию, администратор – все
const visibleTo = async (user) => {
  if (!user) return { status: 'published' };
  if (user.role === 'admin') return {};
  const own = [{ status: 'published' }, { owner: user._id }];
  if (user.role === 'reviewer') {
    const reviewed = await Review.distinct('paper', { reviewer: user._id });
    own.push({ status: { $in: IN_REVIEW } }, { _id: { $in: reviewed } });
  }
  return { $or: own };
};

// Работа, которую пользователь может видеть; чужую скрытую – как несуществующую
const findVisible = async (id, user) => {
  const paper = await Paper.findOne({ _id: id, ...(await visibleTo(user)) });
  if (!paper) throw notFound('Научная работа не найдена');
  return paper;
};

const isOwner = (paper, user) => Boolean(user) && paper.owner.equals(user._id);

// Оценка работы – по рецензиям текущего раунда
const reviewStats = async (paper) => {
  const [stats] = await Review.aggregate([
    { $match: { paper: new mongoose.Types.ObjectId(paper._id), round: paper.round } },
    { $group: { _id: null, count: { $sum: 1 }, average: { $avg: '$score' } } }
  ]);
  return stats ? { reviewsCount: stats.count, averageScore: Math.round(stats.average * 10) / 10 } : { reviewsCount: 0, averageScore: null };
};

const withDetails = async (paper) => {
  await paper.populate(POPULATE);
  const { versions, ...data } = paper.toJSON();
  const versionsCount = versions?.length ?? (await Paper.findById(paper._id).select('versions.number').lean())?.versions?.length ?? 0;
  return { ...data, versionsCount, ...(await reviewStats(paper)) };
};

const list = async (req, res) => {
  const { search, keyword, status, issue, mine, sort, page, limit } = req.valid.query;
  const conditions = [await visibleTo(req.user)];
  if (mine && req.user) conditions.push({ owner: req.user._id });
  if (status) conditions.push({ status });
  if (issue) conditions.push({ issue });
  if (keyword) conditions.push({ keywords: keyword });
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    conditions.push({ $or: [{ title: pattern }, { authors: pattern }, { doi: pattern }, { keywords: pattern }] });
  }
  // В списке полный текст не нужен
  res.json(await paginate(Paper, { $and: conditions }, { page, limit, sort: SORT[sort], populate: POPULATE, select: '-body' }));
};

const getOne = async (req, res) => {
  res.json(await withDetails(await findVisible(req.valid.params.id, req.user)));
};

const create = async (req, res) => {
  const data = req.valid.body;
  const paper = await Paper.create({
    ...data,
    authors: data.authors ?? [req.user.name],
    owner: req.user._id
  });
  res.status(201).json(await withDetails(paper));
};

// Автор правит работу в черновике и на доработке, администратор – всегда
const EDITABLE = ['draft', 'revision'];
const checkEditable = (paper, user) => {
  if (user.role === 'admin') return;
  if (!isOwner(paper, user)) throw forbidden('Изменять работу может только её автор');
  if (!EDITABLE.includes(paper.status)) throw conflict('Работу можно изменять только в черновике или на доработке');
};

const update = async (req, res) => {
  const paper = await findVisible(req.valid.params.id, req.user);
  checkEditable(paper, req.user);
  Object.assign(paper, req.valid.body);
  await paper.save();
  res.json(await withDetails(paper));
};

const remove = async (req, res) => {
  const paper = await findVisible(req.valid.params.id, req.user);
  checkEditable(paper, req.user);
  if (req.user.role !== 'admin' && paper.status !== 'draft') throw conflict('Удалить можно только черновик');
  await Review.deleteMany({ paper: paper._id });
  await paper.deleteOne();
  res.json({ message: 'Научная работа удалена', id: paper.id });
};

const submit = async (req, res) => {
  const paper = await findVisible(req.valid.params.id, req.user);
  if (!isOwner(paper, req.user)) throw forbidden('Подать работу может только её автор');
  if (!EDITABLE.includes(paper.status)) throw conflict('Подать на рецензию можно черновик или исправленную работу');
  if (paper.body.trim().length < 50) throw conflict('Перед подачей напишите текст работы');

  // Исправленная работа уходит на новый раунд; текущий текст сохраняется как версия
  const full = await Paper.findById(paper._id).select('+versions');
  if (full.status === 'revision') full.round += 1;
  full.versions.push({
    number: full.versions.length + 1,
    title: full.title, abstract: full.abstract, body: full.body, authors: full.authors, keywords: full.keywords
  });
  full.status = 'submitted';
  full.submittedAt = new Date();
  await full.save();
  res.json(await withDetails(full));
};

// Отозвать поданную работу можно, пока в текущем раунде нет рецензий:
// последняя версия снимается, работа возвращается в черновик или на доработку
const withdraw = async (req, res) => {
  const found = await findVisible(req.valid.params.id, req.user);
  if (!isOwner(found, req.user)) throw forbidden('Отозвать работу может только её автор');
  if (found.status !== 'submitted') throw conflict('Отозвать можно только поданную работу без рецензий');
  const paper = await Paper.findById(found._id).select('+versions');
  paper.versions.pop();
  if (paper.round > 1) {
    paper.round -= 1;
    paper.status = 'revision';
  } else {
    paper.status = 'draft';
    paper.submittedAt = null;
  }
  await paper.save();
  res.json(await withDetails(paper));
};

const decide = async (req, res) => {
  const { decision, comment } = req.valid.body;
  const paper = await findVisible(req.valid.params.id, req.user);
  if (!IN_REVIEW.includes(paper.status)) throw conflict('Решение принимается только по работе на рецензии');
  if (decision !== 'rejected' && !(await Review.exists({ paper: paper._id, round: paper.round }))) {
    throw conflict('Нельзя принять работу или вернуть на доработку без рецензий');
  }
  paper.status = decision;
  paper.decisionComment = comment;
  paper.decidedAt = new Date();
  await paper.save();
  res.json(await withDetails(paper));
};

// Публикация в выпуске: работа получает DOI вида 10.5555/leetsci.2026.1.2.003
const publish = async (req, res) => {
  const paper = await findVisible(req.valid.params.id, req.user);
  if (paper.status !== 'accepted') throw conflict('Опубликовать можно только принятую работу');
  const issue = await Issue.findById(req.valid.body.issueId);
  if (!issue) throw notFound('Выпуск не найден');
  if (issue.status !== 'open') throw conflict('Выпуск уже вышел, в него нельзя добавить работу');

  const seq = (await Paper.countDocuments({ issue: issue._id })) + 1;
  paper.issue = issue._id;
  paper.doi = `${doiPrefix}/leetsci.${issue.year}.${issue.volume}.${issue.number}.${String(seq).padStart(3, '0')}`;
  paper.status = 'published';
  paper.publishedAt = new Date();
  await paper.save();
  res.json(await withDetails(paper));
};

// Рейтинг опубликованных работ по средней оценке рецензий последнего раунда
const ranking = async (req, res) => {
  const rows = await Review.aggregate([
    { $lookup: { from: 'papers', localField: 'paper', foreignField: '_id', as: 'paperDoc' } },
    { $unwind: '$paperDoc' },
    { $match: { 'paperDoc.status': 'published', $expr: { $eq: ['$round', '$paperDoc.round'] } } },
    { $group: { _id: '$paper', paper: { $first: '$paperDoc' }, reviewsCount: { $sum: 1 }, averageScore: { $avg: '$score' } } },
    { $sort: { averageScore: -1, reviewsCount: -1 } },
    { $limit: 10 },
    {
      $project: {
        _id: 0, id: { $toString: '$_id' }, title: '$paper.title', authors: '$paper.authors', doi: '$paper.doi',
        reviewsCount: 1, averageScore: { $round: ['$averageScore', 1] }
      }
    }
  ]);
  res.json(rows);
};

// История версий: номер, дата и название; полный текст – по номеру версии
const versions = async (req, res) => {
  const visible = await findVisible(req.valid.params.id, req.user);
  const paper = await Paper.findById(visible._id).select('versions.number versions.title versions.submittedAt').lean();
  res.json(paper.versions);
};

const version = async (req, res) => {
  const visible = await findVisible(req.valid.params.id, req.user);
  const paper = await Paper.findById(visible._id).select('+versions').lean();
  const found = paper.versions.find((v) => v.number === req.valid.params.number);
  if (!found) throw notFound('Версия не найдена');
  res.json(found);
};

module.exports = {
  list, getOne, create, update, remove, submit, withdraw, decide, publish, ranking, versions, version,
  findVisible, isOwner, IN_REVIEW
};
