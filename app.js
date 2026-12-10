const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');
const { clientUrls, uploadDir, trustProxy } = require('./config');
const apiRoutes = require('./routes');
const { notFoundRoute, errorHandler } = require('./middleware/errors');

const app = express();

// За прокси адрес клиента берётся из заголовка X-Forwarded-For (нужно для ограничения попыток входа)
app.set('trust proxy', trustProxy);
app.disable('x-powered-by');

app.use(helmet());
app.use(cors({ origin: clientUrls }));
app.use(express.json({ limit: '1mb' }));

// Проверка для healthcheck Docker: 200, если есть связь с MongoDB, иначе 503
app.get('/health', (req, res) => {
  const up = mongoose.connection.readyState === 1;
  res.status(up ? 200 : 503).json({ status: up ? 'ok' : 'error', db: up ? 'up' : 'down', uptime: Math.round(process.uptime()) });
});

// Загруженные рисунки: имена случайные и не меняются, поэтому кэшируются надолго
app.use('/api/uploads', express.static(uploadDir, { immutable: true, maxAge: '30d', index: false }));
app.use('/api', apiRoutes);

app.use(notFoundRoute);
app.use(errorHandler);

module.exports = app;
