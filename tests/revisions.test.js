const path = require('path');
const fs = require('fs');
const { useDatabase, createUser, api, auth, createPaper, submitPaper, reviewData } = require('./helpers');

useDatabase();

let author;
let reviewer;
let admin;
beforeEach(async () => {
  author = await createUser('author');
  reviewer = await createUser('reviewer');
  admin = await createUser('admin');
});

const review = (paper, token = reviewer.token, data = {}) =>
  api().post(`/api/papers/${paper.id}/reviews`).set(auth(token)).send(reviewData(data));
const decide = (paper, decision) =>
  api().post(`/api/papers/${paper.id}/decision`).set(auth(admin.token)).send({ decision, comment: 'Исправить раздел 2' });

describe('Текст и версии рукописи', () => {
  test('без текста работу подать нельзя', async () => {
    const paper = await createPaper(author.token, { body: '' });
    const res = await api().post(`/api/papers/${paper.id}/submit`).set(auth(author.token));
    expect(res.status).toBe(409);
  });

  test('при подаче фиксируется версия 1, в списке работ полного текста нет', async () => {
    const paper = await submitPaper(author.token);
    expect(paper).toMatchObject({ round: 1, versionsCount: 1 });
    expect(paper.versions).toBeUndefined();

    const versions = await api().get(`/api/papers/${paper.id}/versions`).set(auth(author.token));
    expect(versions.body).toHaveLength(1);
    expect(versions.body[0].body).toBeUndefined();

    const v1 = await api().get(`/api/papers/${paper.id}/versions/1`).set(auth(author.token));
    expect(v1.body.body).toContain('$E = mc^2$');

    const list = await api().get('/api/papers?mine=true').set(auth(author.token));
    expect(list.body.items[0].body).toBeUndefined();
  });

  test('чужую версию не видно, несуществующая – 404', async () => {
    const paper = await createPaper(author.token);
    const other = await createUser('author');
    expect((await api().get(`/api/papers/${paper.id}/versions`).set(auth(other.token))).status).toBe(404);
    expect((await api().get(`/api/papers/${paper.id}/versions/5`).set(auth(author.token))).status).toBe(404);
  });
});

describe('Доработка и второй раунд', () => {
  test('на доработку – только после рецензии', async () => {
    const paper = await submitPaper(author.token);
    expect((await decide(paper, 'revision')).status).toBe(409);
  });

  test('доработка → правка → версия 2 → новый раунд рецензий', async () => {
    const paper = await submitPaper(author.token);
    await review(paper, reviewer.token, { score: 5, verdict: 'major' });
    const revision = await decide(paper, 'revision');
    expect(revision.body).toMatchObject({ status: 'revision', decisionComment: 'Исправить раздел 2' });

    // на доработке рецензию не изменить, а автор правит текст
    const edited = await api().patch(`/api/papers/${paper.id}`).set(auth(author.token)).send({ body: '## Введение\n\nИсправленный текст работы, раздел 2 переписан полностью по замечаниям.' });
    expect(edited.status).toBe(200);

    const resubmitted = await api().post(`/api/papers/${paper.id}/submit`).set(auth(author.token));
    expect(resubmitted.body).toMatchObject({ status: 'submitted', round: 2, versionsCount: 2, reviewsCount: 0 });

    // тот же рецензент пишет рецензию на версию 2, оценка считается по новому раунду
    const second = await review(paper, reviewer.token, { score: 9, verdict: 'accept' });
    expect(second.status).toBe(201);
    expect(second.body.round).toBe(2);
    expect((await review(paper, reviewer.token)).status).toBe(409);

    const accepted = await decide(paper, 'accepted');
    expect(accepted.body).toMatchObject({ status: 'accepted', averageScore: 9, reviewsCount: 1 });

    const reviews = await api().get(`/api/papers/${paper.id}/reviews`).set(auth(author.token));
    expect(reviews.body.map((r) => [r.round, r.reviewer.name])).toEqual([[1, 'Рецензент 1'], [2, 'Рецензент 1']]);
    const v1 = await api().get(`/api/papers/${paper.id}/versions/1`).set(auth(author.token));
    expect(v1.body.body).not.toContain('Исправленный');
  });

  test('отзыв второй версии возвращает работу на доработку', async () => {
    const paper = await submitPaper(author.token);
    await review(paper);
    await decide(paper, 'revision');
    await api().post(`/api/papers/${paper.id}/submit`).set(auth(author.token));
    const res = await api().post(`/api/papers/${paper.id}/withdraw`).set(auth(author.token));
    expect(res.body).toMatchObject({ status: 'revision', round: 1, versionsCount: 1 });
  });

  test('работу на доработке автор удалить не может', async () => {
    const paper = await submitPaper(author.token);
    await review(paper);
    await decide(paper, 'revision');
    expect((await api().delete(`/api/papers/${paper.id}`).set(auth(author.token))).status).toBe(409);
  });
});

describe('Загрузка рисунков', () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4170000000049454e44ae426082', 'hex');

  test('автор загружает PNG и получает адрес, файл отдаётся', async () => {
    const res = await api().post('/api/uploads').set(auth(author.token)).attach('file', png, { filename: 'рисунок.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(/^\/api\/uploads\/[0-9a-f]{24}\.png$/);
    const file = await api().get(res.body.url);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('image/png');
    fs.rmSync(path.join(__dirname, '..', 'uploads', path.basename(res.body.url)));
  });

  test('SVG и запросы без файла отклоняются, гостю и рецензенту загрузка закрыта', async () => {
    const svg = await api().post('/api/uploads').set(auth(author.token)).attach('file', Buffer.from('<svg/>'), { filename: 'x.svg', contentType: 'image/svg+xml' });
    expect(svg.status).toBe(400);
    expect((await api().post('/api/uploads').set(auth(author.token))).status).toBe(400);
    expect((await api().post('/api/uploads').set(auth(reviewer.token)).attach('file', png, 'a.png')).status).toBe(403);
    expect((await api().post('/api/uploads').attach('file', png, 'a.png')).status).toBe(401);
  });
});
