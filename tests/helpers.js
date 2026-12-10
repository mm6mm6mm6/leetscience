const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const User = require('../models/User');
const Issue = require('../models/Issue');
const { signToken } = require('../middleware/auth');

let mongo;

// Отдельная база в памяти на каждый файл тестов, очистка после каждого теста
const useDatabase = () => {
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
  });
  afterEach(async () => {
    await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
};

let counter = 0;
const createUser = async (role = 'author', overrides = {}) => {
  counter += 1;
  const user = new User({ email: `${role}${counter}@test.by`, name: `${role} ${counter}`, role, ...overrides });
  await user.setPassword('secret123');
  await user.save();
  return { user, token: signToken(user) };
};

const api = () => request(app);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

const paperData = (overrides = {}) => ({
  title: 'Тестовая научная работа',
  abstract: 'Аннотация тестовой работы',
  authors: ['Тестов Т. Т.'],
  keywords: ['тест'],
  pagesCount: 5,
  body: '## Введение\n\nТекст тестовой работы с формулой $E = mc^2$ и достаточной длиной для подачи.',
  ...overrides
});

const createPaper = async (token, overrides) => {
  const res = await api().post('/api/papers').set(auth(token)).send(paperData(overrides));
  expect(res.status).toBe(201);
  return res.body;
};

const submitPaper = async (token, overrides) => {
  const paper = await createPaper(token, overrides);
  const res = await api().post(`/api/papers/${paper.id}/submit`).set(auth(token));
  expect(res.status).toBe(200);
  return res.body;
};

const reviewData = (overrides = {}) => ({ score: 8, verdict: 'minor', comment: 'Хорошая работа, есть мелкие замечания', ...overrides });

const createIssue = (overrides = {}) =>
  Issue.create({ year: 2026, volume: 1, number: 1, title: 'Тестовый выпуск', ...overrides });

module.exports = { useDatabase, createUser, api, auth, paperData, createPaper, submitPaper, reviewData, createIssue };
