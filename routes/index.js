const express = require('express');
const rateLimit = require('express-rate-limit');
const { env } = require('../config');
const { authenticate, optionalAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { idParams } = require('../validators/common');
const v = {
  auth: require('../validators/auth'),
  users: require('../validators/users'),
  papers: require('../validators/papers'),
  reviews: require('../validators/reviews'),
  issues: require('../validators/issues')
};
const auth = require('../controllers/auth');
const users = require('../controllers/users');
const papers = require('../controllers/papers');
const reviews = require('../controllers/reviews');
const issues = require('../controllers/issues');
const stats = require('../controllers/stats');
const uploads = require('../controllers/uploads');

const router = express.Router();
const admin = [authenticate, requireRole('admin')];

// Защита от перебора паролей: 20 попыток входа и регистрации за 15 минут с одного адреса.
// Действует в рабочем режиме; при разработке и в тестах не мешает частым входам
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env !== 'production',
  message: { error: 'Слишком много попыток, повторите через 15 минут' }
});

// Аутентификация и профиль
router.post('/auth/register', authLimiter, validate({ body: v.auth.register }), auth.register);
router.post('/auth/login', authLimiter, validate({ body: v.auth.login }), auth.login);
router.post('/auth/demo', authLimiter, validate({ body: v.auth.demo }), auth.demo);
router.get('/auth/me', authenticate, auth.getMe);
router.patch('/auth/me', authenticate, validate({ body: v.auth.updateMe }), auth.updateMe);

// Пользователи (администратор)
router.get('/users', admin, validate({ query: v.users.list }), users.list);
router.get('/users/:id', admin, validate({ params: idParams }), users.getOne);
router.patch('/users/:id', admin, validate({ params: idParams, body: v.users.update }), users.update);
router.delete('/users/:id', admin, validate({ params: idParams }), users.remove);

// Научные работы
router.get('/papers', optionalAuth, validate({ query: v.papers.list }), papers.list);
router.get('/papers/ranking', papers.ranking);
router.get('/papers/:id', optionalAuth, validate({ params: idParams }), papers.getOne);
router.post('/papers', authenticate, requireRole('author', 'admin'), validate({ body: v.papers.create }), papers.create);
router.patch('/papers/:id', authenticate, validate({ params: idParams, body: v.papers.update }), papers.update);
router.delete('/papers/:id', authenticate, validate({ params: idParams }), papers.remove);
router.post('/papers/:id/submit', authenticate, validate({ params: idParams }), papers.submit);
router.post('/papers/:id/withdraw', authenticate, validate({ params: idParams }), papers.withdraw);
router.post('/papers/:id/decision', admin, validate({ params: idParams, body: v.papers.decision }), papers.decide);
router.post('/papers/:id/publish', admin, validate({ params: idParams, body: v.papers.publish }), papers.publish);
router.get('/papers/:id/versions', optionalAuth, validate({ params: idParams }), papers.versions);
router.get('/papers/:id/versions/:number', optionalAuth, validate({ params: v.papers.versionParams }), papers.version);

// Рисунки к статьям
router.post('/uploads', authenticate, requireRole('author', 'admin'), uploads.receive, uploads.create);

// Рецензии
router.get('/papers/:paperId/reviews', optionalAuth, validate({ params: v.reviews.paperParams }), reviews.listForPaper);
router.post('/papers/:paperId/reviews', authenticate, requireRole('reviewer'),
  validate({ params: v.reviews.paperParams, body: v.reviews.create }), reviews.create);
router.get('/reviews', authenticate, requireRole('reviewer', 'admin'), validate({ query: v.reviews.list }), reviews.list);
router.get('/reviews/:id', authenticate, validate({ params: idParams }), reviews.getOne);
router.patch('/reviews/:id', authenticate, validate({ params: idParams, body: v.reviews.update }), reviews.update);
router.delete('/reviews/:id', authenticate, validate({ params: idParams }), reviews.remove);

// Выпуски журнала
router.get('/issues', validate({ query: v.issues.list }), issues.list);
router.get('/issues/:id', validate({ params: idParams }), issues.getOne);
router.post('/issues', admin, validate({ body: v.issues.create }), issues.create);
router.patch('/issues/:id', admin, validate({ params: idParams, body: v.issues.update }), issues.update);
router.delete('/issues/:id', admin, validate({ params: idParams }), issues.remove);
router.post('/issues/:id/publish', admin, validate({ params: idParams }), issues.publish);

// Статистика
router.get('/stats/summary', stats.summary);
router.get('/stats', admin, stats.admin);

module.exports = router;
