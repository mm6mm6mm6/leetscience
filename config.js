require('dotenv').config({ quiet: true });

const env = process.env.NODE_ENV || 'development';

if (env === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET не задан: в рабочем режиме сервер без секрета не запускается');
}

module.exports = {
  env,
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/leetscience',
  jwtSecret: process.env.JWT_SECRET || 'dev_only_secret_change_me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  // Несколько адресов клиента – через запятую
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((url) => url.trim()),
  // 10.5555 – тестовый префикс DOI, реальный выдаёт регистрационное агентство (Crossref, DataCite)
  doiPrefix: process.env.DOI_PREFIX || '10.5555',
  // Ключ быстрого входа в тестовые аккаунты (/login?demo=ключ). В рабочем режиме без DEMO_KEY вход выключен,
  // при разработке и в тестах ключ – «dev»
  // Сколько прокси стоит перед сервером: 1 – nginx клиента, 2 – ещё и Caddy на боевом сервере
  trustProxy: Number(process.env.TRUST_PROXY) || 1,
  demoKey: process.env.DEMO_KEY || (env === 'production' ? '' : 'dev'),
  demoEmails: ['admin@leetscience.org', 'author@leetscience.org', 'reviewer@leetscience.org'],
  // Рисунки статей; в Docker – отдельный том
  uploadDir: process.env.UPLOAD_DIR || require('path').join(__dirname, 'uploads')
};
