const Review = require('../models/Review');
const Paper = require('../models/Paper');
const { findVisible, isOwner, IN_REVIEW } = require('./papers');
const { paginate } = require('../utils/query');
const { notFound, forbidden, conflict } = require('../utils/httpError');

const REVIEWER = { path: 'reviewer', select: 'name email affiliation' };
const PAPER = { path: 'paper', select: 'title status owner round' };

// Слепое рецензирование: имя рецензента видят только он сам и администратор,
// остальным рецензия показывается как «Рецензент N»; номер у рецензента один во всех раундах
const present = (review, user, number) => {
  const data = review.toJSON();
  const reviewerId = review.reviewer._id ?? review.reviewer;
  const canSee = user && (user.role === 'admin' || reviewerId.equals(user._id));
  if (!canSee) data.reviewer = { name: `Рецензент ${number}` };
  return data;
};

const listForPaper = async (req, res) => {
  const paper = await findVisible(req.valid.params.paperId, req.user);
  const allowed = paper.status === 'published' ||
    (req.user && (['admin', 'reviewer'].includes(req.user.role) || isOwner(paper, req.user)));
  if (!allowed) throw forbidden('Рецензии этой работы пока закрыты');

  const reviews = await Review.find({ paper: paper._id }).sort({ round: 1, createdAt: 1 }).populate(REVIEWER);
  const numbers = new Map();
  for (const review of reviews) {
    const key = review.reviewer._id.toString();
    if (!numbers.has(key)) numbers.set(key, numbers.size + 1);
  }
  res.json(reviews.map((review) => present(review, req.user, numbers.get(review.reviewer._id.toString()))));
};

// Свои рецензии для рецензента, все – для администратора
const list = async (req, res) => {
  const { paper, page, limit } = req.valid.query;
  const filter = req.user.role === 'admin' ? {} : { reviewer: req.user._id };
  if (paper) filter.paper = paper;
  res.json(await paginate(Review, filter, { page, limit, populate: [REVIEWER, PAPER] }));
};

const loadReview = async (id) => {
  const review = await Review.findById(id).populate(REVIEWER).populate(PAPER);
  if (!review || !review.paper) throw notFound('Рецензия не найдена');
  return review;
};

const isAuthor = (review, user) => review.reviewer._id.equals(user._id);

const getOne = async (req, res) => {
  const review = await loadReview(req.valid.params.id);
  const paperOwner = review.paper.owner.equals(req.user._id);
  if (!(req.user.role === 'admin' || isAuthor(review, req.user) || paperOwner)) throw notFound('Рецензия не найдена');
  res.json(present(review, req.user, 1));
};

const create = async (req, res) => {
  const paper = await findVisible(req.valid.params.paperId, req.user);
  if (!IN_REVIEW.includes(paper.status)) throw conflict('Рецензию можно написать только на работу, поданную на рецензию');
  if (isOwner(paper, req.user)) throw forbidden('Нельзя рецензировать свою работу');
  if (await Review.exists({ paper: paper._id, reviewer: req.user._id, round: paper.round })) {
    throw conflict('Вы уже написали рецензию на эту версию работы');
  }

  const review = await Review.create({ ...req.valid.body, paper: paper._id, reviewer: req.user._id, round: paper.round });
  if (paper.status === 'submitted') {
    paper.status = 'under_review';
    await paper.save();
  }
  await review.populate(REVIEWER);
  res.status(201).json(present(review, req.user, 1));
};

// Рецензент меняет и удаляет рецензию, пока по её раунду не принято решение
const checkOpen = (review) => {
  if (!IN_REVIEW.includes(review.paper.status) || review.round !== review.paper.round) {
    throw conflict('По работе уже принято решение, рецензия закрыта');
  }
};

const update = async (req, res) => {
  const review = await loadReview(req.valid.params.id);
  if (!isAuthor(review, req.user)) throw forbidden('Изменять рецензию может только её автор');
  checkOpen(review);
  Object.assign(review, req.valid.body);
  await review.save();
  res.json(present(review, req.user, 1));
};

const remove = async (req, res) => {
  const review = await loadReview(req.valid.params.id);
  if (req.user.role !== 'admin') {
    if (!isAuthor(review, req.user)) throw forbidden('Удалить рецензию может только её автор');
    checkOpen(review);
  }
  await review.deleteOne();

  // Без рецензий в текущем раунде работа возвращается в статус «подана»
  if (review.paper.status === 'under_review' && !(await Review.exists({ paper: review.paper._id, round: review.paper.round }))) {
    await Paper.updateOne({ _id: review.paper._id }, { status: 'submitted' });
  }
  res.json({ message: 'Рецензия удалена', id: review.id });
};

module.exports = { listForPaper, list, getOne, create, update, remove };
