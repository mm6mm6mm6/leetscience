const { useDatabase, createUser, api, auth, createPaper, createIssue } = require('./helpers');
const Paper = require('../models/Paper');

useDatabase();

let author, admin;
beforeEach(async () => {
  [author, admin] = await Promise.all([createUser('author'), createUser('admin')]);
});

const issueData = { year: 2026, volume: 1, number: 4, title: 'Выпуск для проверки' };

describe('Выпуски', () => {
  test('администратор создаёт, изменяет и удаляет выпуск', async () => {
    const created = await api().post('/api/issues').set(auth(admin.token)).send(issueData);
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('open');
    const updated = await api().patch(`/api/issues/${created.body.id}`).set(auth(admin.token)).send({ title: 'Новое название' });
    expect(updated.body.title).toBe('Новое название');
    expect((await api().delete(`/api/issues/${created.body.id}`).set(auth(admin.token))).status).toBe(200);
  });

  test('автор не управляет выпусками, а список доступен всем', async () => {
    expect((await api().post('/api/issues').set(auth(author.token)).send(issueData)).status).toBe(403);
    await createIssue();
    expect((await api().get('/api/issues')).body).toHaveLength(1);
  });

  test('повтор года, тома и номера – 409', async () => {
    await api().post('/api/issues').set(auth(admin.token)).send(issueData);
    expect((await api().post('/api/issues').set(auth(admin.token)).send(issueData)).status).toBe(409);
  });

  test('выпуск с работами нельзя удалить и перенумеровать, пустой – выпустить', async () => {
    const issue = await createIssue();
    expect((await api().post(`/api/issues/${issue.id}/publish`).set(auth(admin.token))).status).toBe(409);

    const paper = await createPaper(author.token);
    await Paper.updateOne({ _id: paper.id }, { issue: issue._id, status: 'published', doi: '10.5555/test.1' });
    expect((await api().delete(`/api/issues/${issue.id}`).set(auth(admin.token))).status).toBe(409);
    expect((await api().patch(`/api/issues/${issue.id}`).set(auth(admin.token)).send({ number: 9 })).status).toBe(409);

    const published = await api().post(`/api/issues/${issue.id}/publish`).set(auth(admin.token));
    expect(published.body.status).toBe('published');
    const details = await api().get(`/api/issues/${issue.id}`);
    expect(details.body.papers).toHaveLength(1);
  });
});

describe('Пользователи (администратор)', () => {
  test('список пользователей с фильтром по роли', async () => {
    await createUser('reviewer');
    const res = await api().get('/api/users?role=reviewer').set(auth(admin.token));
    expect(res.body.total).toBe(1);
    expect((await api().get('/api/users').set(auth(author.token))).status).toBe(403);
  });

  test('смена роли действует сразу, без нового входа', async () => {
    await api().patch(`/api/users/${author.user.id}`).set(auth(admin.token)).send({ role: 'reviewer' });
    const res = await api().post('/api/papers').set(auth(author.token)).send({ title: 'Работа после смены роли' });
    expect(res.status).toBe(403);
  });

  test('администратор не снимает роль с себя и не удаляет себя', async () => {
    expect((await api().patch(`/api/users/${admin.user.id}`).set(auth(admin.token)).send({ role: 'author' })).status).toBe(400);
    expect((await api().delete(`/api/users/${admin.user.id}`).set(auth(admin.token))).status).toBe(400);
  });

  test('пользователя с работами удалить нельзя, без работ – можно', async () => {
    await createPaper(author.token);
    expect((await api().delete(`/api/users/${author.user.id}`).set(auth(admin.token))).status).toBe(409);
    const free = await createUser('reviewer');
    expect((await api().delete(`/api/users/${free.user.id}`).set(auth(admin.token))).status).toBe(200);
  });

  test('статистика для администратора', async () => {
    await createPaper(author.token);
    const res = await api().get('/api/stats').set(auth(admin.token));
    expect(res.body.papers).toEqual({ draft: 1 });
    expect(res.body.users).toMatchObject({ author: 1, admin: 1 });
  });
});

describe('Общие ошибки', () => {
  test('неизвестный маршрут – 404, кривой JSON – 400', async () => {
    expect((await api().get('/api/unknown')).status).toBe(404);
    const res = await api().post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
  });

  test('заголовки безопасности helmet', async () => {
    const res = await api().get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
