const { useDatabase, createUser, api } = require('./helpers');

useDatabase();

// В тестах ключ быстрого входа – «dev» (config.js)
describe('Быстрый вход в тестовые аккаунты', () => {
  beforeEach(async () => {
    await createUser('admin', { email: 'admin@leetscience.org' });
    await createUser('author', { email: 'outsider@test.by' });
  });

  test('с верным ключом выдаётся токен тестового аккаунта', async () => {
    const res = await api().post('/api/auth/demo').send({ key: 'dev', email: 'admin@leetscience.org' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
    expect(res.body.token).toBeTruthy();
  });

  test('неверный ключ и чужой email выглядят как несуществующий маршрут', async () => {
    const wrong = await api().post('/api/auth/demo').send({ key: 'guess', email: 'admin@leetscience.org' });
    expect(wrong.status).toBe(404);
    const outsider = await api().post('/api/auth/demo').send({ key: 'dev', email: 'outsider@test.by' });
    expect(outsider.status).toBe(404);
    expect(wrong.body).toEqual(outsider.body);
  });
});
