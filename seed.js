const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { connectDB } = require('./db');
const crypto = require('crypto');
const { doiPrefix, uploadDir, env } = require('./config');
const User = require('./models/User');
const Paper = require('./models/Paper');
const Review = require('./models/Review');
const Issue = require('./models/Issue');
const Message = require('./models/Message');

const USERS = [
  { key: 'admin', email: 'admin@leetscience.org', password: 'admin123', name: 'Редакция LeetScience', role: 'admin', affiliation: 'БГУИР' },
  { key: 'author', email: 'author@leetscience.org', password: 'author123', name: 'Фомичёв М. А.', role: 'author', affiliation: 'БГУИР, кафедра ИТАС' },
  { key: 'author2', email: 'ivanova@leetscience.org', password: 'author123', name: 'Иванова А. С.', role: 'author', affiliation: 'БГУ' },
  { key: 'reviewer', email: 'reviewer@leetscience.org', password: 'reviewer123', name: 'Смирнов Д. И.', role: 'reviewer', affiliation: 'БНТУ' },
  { key: 'reviewer2', email: 'petrova@leetscience.org', password: 'reviewer123', name: 'Петрова Е. Н.', role: 'reviewer', affiliation: 'ОИПИ НАН Беларуси' }
];

const ISSUES = [
  { key: 'i1', year: 2026, volume: 1, number: 1, title: 'Открытая наука и цифровые платформы', status: 'published', publishedAt: new Date('2026-06-30') },
  { key: 'i2', year: 2026, volume: 1, number: 2, title: 'Методы рецензирования и наукометрия', status: 'open' }
];

// Тексты статей и рисунки – в seed-data: демонстрационные материалы, данные в них синтетические
const DATA = path.join(__dirname, 'seed-data');
const article = (name) => fs.readFileSync(path.join(DATA, 'articles', `${name}.md`), 'utf8');

const PAPERS = [
  {
    key: 'p1', body: article('p1-http3'), owner: 'author', status: 'published', issue: 'i1', seq: 1,
    title: 'HTTP/3 без магии: зачем веб переехал на UDP',
    authors: ['Фомичёв М. А.'],
    abstract: 'Разбираем, какие проблемы HTTP/2 не мог решить из-за TCP, как QUIC сокращает рукопожатие до одного RTT, убирает блокировку начала очереди и переживает смену сети, и чем за это пришлось заплатить.',
    keywords: ['http3', 'quic', 'сети', 'tls'], pagesCount: 9
  },
  {
    key: 'p2', body: article('p2-git'), owner: 'author2', status: 'published', issue: 'i1', seq: 2,
    title: 'Git изнутри: что на самом деле лежит в папке .git',
    authors: ['Иванова А. С.', 'Фомичёв М. А.'],
    abstract: 'Три типа объектов, хеш от содержимого и ветка размером в 41 байт. После этой статьи rebase и reset перестанут быть заклинаниями.',
    keywords: ['git', 'внутреннее устройство', 'sha-1'], pagesCount: 8
  },
  {
    key: 'p3', body: article('p3-ratelimit'), owner: 'author', status: 'accepted', round: 2,
    title: 'Rate limiting на практике: окна, токены и подвох на границе секунды',
    authors: ['Фомичёв М. А.', 'Смирнов Д. И.'],
    abstract: 'Сравниваем фиксированное окно, скользящее окно и ведро с токенами. Показываем, почему самый популярный вариант пропускает двойной лимит, и что меняется, когда серверов больше одного.',
    keywords: ['rate limiting', 'api', 'redis', 'алгоритмы'], pagesCount: 10,
    decisionComment: 'Принять. Раздел о распределённом лимите добавлен, замечания первого раунда учтены.',
    // Первая версия без раздела «Ограничения»: его попросил добавить рецензент
    firstVersion: (body) => body.replace(/## Ограничения[\s\S]*?(?=## Итог)/, '')
  },
  {
    key: 'p4', body: article('p4-telegram'), owner: 'author2', status: 'under_review',
    title: 'Разбор уязвимости Telegram Desktop: как опечатка «pywz» превращала видео в скрипт',
    authors: ['Иванова А. С.'],
    abstract: 'Без эксплойтов разбираем, как десктопный клиент решает, опасен ли файл, почему одна переставленная буква в списке расширений обошла предупреждение и почему чёрные списки – слабая защита.',
    keywords: ['безопасность', 'telegram', 'rce', 'windows'], pagesCount: 8
  },
  {
    key: 'p5', body: article('p5-doom'), owner: 'author', status: 'submitted',
    title: 'Doom на микроволновке: что нужно, чтобы запустить Doom где угодно',
    authors: ['Фомичёв М. А.'],
    abstract: 'Открытые исходники, арифметика с фиксированной точкой и шесть функций doomgeneric. Разбираем, почему Doom портируют на всё подряд и что на самом деле стоит за роликами с бытовой техникой.',
    keywords: ['doom', 'embedded', 'c', 'портирование'], pagesCount: 9
  },
  {
    key: 'p6', body: article('p6-rust'), owner: 'author2', status: 'rejected',
    title: 'Перепишем всё на Rust, и бэкенд станет быстрее',
    authors: ['Иванова А. С.'],
    abstract: 'Оценка выигрыша от переписывания сервиса с Node.js на Rust по закону Амдала.',
    keywords: ['rust', 'node.js', 'производительность'], pagesCount: 3,
    decisionComment: 'Отклонить: в оценке принято, что весь ответ – это вычисления. Нет ни одного замера, где сервис тратит время.'
  },
  {
    key: 'p7', body: article('p7-docker'), owner: 'author', status: 'draft',
    title: 'Docker-образ на 130 МБ вместо гигабайта',
    authors: ['Фомичёв М. А.'],
    abstract: 'Черновик: многоэтапная сборка и distroless для Node.js-сервиса.',
    keywords: ['docker', 'devops'], pagesCount: 4
  }
];

const REVIEWS = [
  { paper: 'p1', reviewer: 'reviewer', score: 9, verdict: 'accept', comment: 'Понятное объяснение без потери точности. Модель блокировки очереди простая, но честно названа моделью.' },
  { paper: 'p1', reviewer: 'reviewer2', score: 8, verdict: 'minor', comment: 'Стоит упомянуть DNS-запись HTTPS как второй способ узнать про HTTP/3, кроме Alt-Svc.' },
  { paper: 'p2', reviewer: 'reviewer', score: 8, verdict: 'minor', comment: 'Хорошо бы сказать про переход git на SHA-256 и чем он отличается.' },
  { paper: 'p3', round: 1, reviewer: 'reviewer', score: 6, verdict: 'major', comment: 'Все примеры работают в одном процессе. Как только серверов два, лимит удваивается. Нужен раздел про общее хранилище и атомарность.' },
  { paper: 'p3', round: 1, reviewer: 'reviewer2', score: 7, verdict: 'minor', comment: 'Формула скользящего окна приближённая – укажите, при каком распределении запросов она ошибается.' },
  { paper: 'p3', round: 2, reviewer: 'reviewer', score: 9, verdict: 'accept', comment: 'Раздел с Redis и Lua-скриптом закрывает замечание. Можно публиковать.' },
  { paper: 'p3', round: 2, reviewer: 'reviewer2', score: 8, verdict: 'minor', comment: 'Замечание учтено. Мелочь: в таблице сравнения добавить сложность по времени.' },
  { paper: 'p4', reviewer: 'reviewer2', score: 7, verdict: 'minor', comment: 'Хорошо, что без эксплойта. Нужны ссылки на первоисточники: заявления разработчиков и разборы исследователей.' },
  { paper: 'p6', reviewer: 'reviewer', score: 3, verdict: 'reject', comment: 'p = 1 означает, что сервис только считает. У типичного бэкенда большая часть времени – ожидание базы и сети. При p = 0,15 закон Амдала даёт ускорение 1,13, а не 4.' }
];

const MESSAGES = [
  { author: 'reviewer', text: 'Коллеги, по разбору Telegram нужна ещё одна рецензия.' },
  { author: 'reviewer2', text: 'Возьму её на этой неделе.' },
  { author: 'admin', text: 'Выпуск № 2 закрываем к концу месяца.' }
];

// Подача фиксирует версию; у работы во втором раунде две версии с разницей в 10 дней
const versionsOf = (data, firstVersion, submitted) => {
  const snapshot = (number, body, date) => ({
    number, title: data.title, abstract: data.abstract, body, authors: data.authors, keywords: data.keywords, submittedAt: date
  });
  if (!firstVersion) return [snapshot(1, data.body, submitted)];
  return [snapshot(1, firstVersion(data.body), new Date(submitted.getTime() - 10 * 24 * 60 * 60 * 1000)), snapshot(2, data.body, submitted)];
};

const seed = async () => {
  await connectDB();
  await Promise.all([User, Paper, Review, Issue, Message].map((model) => model.deleteMany({})));
  await Promise.all([User, Paper, Review, Issue, Message].map((model) => model.syncIndexes()));

  const users = {};
  // В рабочем режиме пароли из списка не годятся: они есть в открытом коде.
  // Каждому аккаунту даётся случайный пароль, он печатается один раз
  const generated = [];
  for (const { key, password, ...data } of USERS) {
    const user = new User(data);
    const secret = env === 'production' ? crypto.randomBytes(12).toString('base64url') : password;
    if (env === 'production') generated.push(`${data.email}  ${secret}`);
    await user.setPassword(secret);
    users[key] = await user.save();
  }
  if (generated.length) console.log(`Пароли тестовых аккаунтов (сохраните, больше не покажутся):\n${generated.join('\n')}`);

  const issues = {};
  for (const { key, ...data } of ISSUES) issues[key] = await Issue.create(data);

  const papers = {};
  const day = 24 * 60 * 60 * 1000;
  // Рисунки статей кладутся в папку загрузок под именами seed-*.png
  fs.mkdirSync(uploadDir, { recursive: true });
  for (const file of fs.readdirSync(uploadDir)) {
    if (file.startsWith('seed-')) fs.rmSync(path.join(uploadDir, file));
  }
  for (const file of fs.readdirSync(path.join(DATA, 'figures'))) {
    fs.copyFileSync(path.join(DATA, 'figures', file), path.join(uploadDir, `seed-${file}`));
  }

  for (const [i, { key, owner, issue, seq, firstVersion, ...data }] of PAPERS.entries()) {
    const submitted = data.status !== 'draft' ? new Date(Date.now() - (60 - i * 5) * day) : null;
    const decided = ['accepted', 'rejected', 'published'].includes(data.status) ? new Date(submitted.getTime() + 20 * day) : null;
    const target = issue && issues[issue];
    papers[key] = await Paper.create({
      ...data,
      owner: users[owner]._id,
      issue: target?._id ?? null,
      doi: target ? `${doiPrefix}/leetsci.${target.year}.${target.volume}.${target.number}.${String(seq).padStart(3, '0')}` : null,
      submittedAt: submitted,
      decidedAt: decided,
      publishedAt: target ? new Date(decided.getTime() + 5 * day) : null,
      versions: submitted ? versionsOf(data, firstVersion, submitted) : []
    });
  }

  // Рецензия пишется через 4–8 дней после подачи своей версии; дата ставится в обход автоматической
  for (const [i, { paper, reviewer, ...data }] of REVIEWS.entries()) {
    const doc = papers[paper];
    const versions = (await Paper.findById(doc._id).select('versions').lean()).versions;
    const base = versions[(data.round ?? 1) - 1]?.submittedAt ?? doc.submittedAt;
    const review = await Review.create({ ...data, paper: doc._id, reviewer: users[reviewer]._id });
    const at = new Date(base.getTime() + (4 + (i % 5)) * day);
    await Review.updateOne({ _id: review._id }, { $set: { createdAt: at, updatedAt: at } }, { timestamps: false });
  }
  for (const { author, text } of MESSAGES) {
    await Message.create({ author: users[author]._id, text });
  }

  console.log(`Добавлено: пользователей ${USERS.length}, выпусков ${ISSUES.length}, работ ${PAPERS.length}, рецензий ${REVIEWS.length}, сообщений ${MESSAGES.length}`);
  await mongoose.disconnect();
};

seed().catch((error) => {
  console.error('Ошибка заполнения базы:', error);
  process.exit(1);
});
