const { ZodError } = require('zod');
const { HttpError } = require('../utils/httpError');

const notFoundRoute = (req, res) => {
  res.status(404).json({ error: 'Маршрут не найден' });
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...(err.details && { details: err.details }) });
  }
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }));
    return res.status(400).json({ error: 'Некорректные данные запроса', details });
  }
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return res.status(400).json({ error: 'Некорректные данные', details });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ error: `Некорректный идентификатор: ${err.value}` });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: 'Запись с таким значением уже существует', fields: Object.keys(err.keyValue || {}) });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Тело запроса – некорректный JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Слишком большое тело запроса' });
  }
  console.error('Необработанная ошибка сервера:', err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
};

module.exports = { notFoundRoute, errorHandler };
