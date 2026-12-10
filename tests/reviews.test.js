const { useDatabase, createUser, api, auth, createPaper, submitPaper, reviewData } = require('./helpers');

useDatabase();

let author, reviewer, reviewer2, admin, paper;
beforeEach(async () => {
  [author, reviewer, reviewer2, admin] = await Promise.all([
    createUser('author'), createUser('reviewer'), createUser('reviewer'), createUser('admin')
  ]);
  paper = await submitPaper(author.token);
});

const review = (token, data) => api().post(`/api/papers/${paper.id}/reviews`).set(auth(token)).send(reviewData(data));

describe('Создание рецензий', () => {
  test('первая рецензия переводит работу в статус «на рецензии»', async () => {
    const res = await review(reviewer.token);
    expect(res.status).toBe(201);
    expect(res.body.reviewer.id).toBe(reviewer.user.id);
    const updated = await api().get(`/api/papers/${paper.id}`).set(auth(author.token));
    expect(updated.body).toMatchObject({ status: 'under_review', reviewsCount: 1 });
  });

  test('одна рецензия от одного рецензента', async () => {
    await review(reviewer.token);
    expect((await review(reviewer.token)).status).toBe(409);
  });

  test('автор и администратор не пишут рецензии', async () => {
    expect((await review(author.token)).status).toBe(403);
    expect((await review(admin.token)).status).toBe(403);
  });

  test('на черновик рецензию не написать', async () => {
    const draft = await createPaper(author.token);
    const res = await api().post(`/api/papers/${draft.id}/reviews`).set(auth(reviewer.token)).send(reviewData());
    expect(res.status).toBe(404); // черновик рецензенту не виден
  });

  test('валидация оценки и комментария', async () => {
    const res = await review(reviewer.token, { score: 11, comment: 'коротко' });
    expect(res.status).toBe(400);
    expect(res.body.details.map((d) => d.field).sort()).toEqual(['comment', 'score']);
  });
});

describe('Слепое рецензирование', () => {
  test('автор работы видит рецензии без имён рецензентов', async () => {
    await review(reviewer.token);
    await review(reviewer2.token);
    const res = await api().get(`/api/papers/${paper.id}/reviews`).set(auth(author.token));
    expect(res.body.map((r) => r.reviewer)).toEqual([{ name: 'Рецензент 1' }, { name: 'Рецензент 2' }]);
  });

  test('администратор видит имена рецензентов', async () => {
    await review(reviewer.token);
    const res = await api().get(`/api/papers/${paper.id}/reviews`).set(auth(admin.token));
    expect(res.body[0].reviewer.email).toBe(reviewer.user.email);
  });

  test('гость не видит рецензии неопубликованной работы', async () => {
    expect((await api().get(`/api/papers/${paper.id}/reviews`)).status).toBe(404);
  });
});

describe('Изменение и удаление рецензий', () => {
  test('рецензент правит свою рецензию, чужую – нет', async () => {
    const { body } = await review(reviewer.token);
    const own = await api().patch(`/api/reviews/${body.id}`).set(auth(reviewer.token)).send({ score: 5 });
    expect(own.body.score).toBe(5);
    expect((await api().patch(`/api/reviews/${body.id}`).set(auth(reviewer2.token)).send({ score: 1 })).status).toBe(403);
  });

  test('после решения по работе рецензия закрыта', async () => {
    const { body } = await review(reviewer.token);
    await api().post(`/api/papers/${paper.id}/decision`).set(auth(admin.token)).send({ decision: 'rejected' });
    expect((await api().patch(`/api/reviews/${body.id}`).set(auth(reviewer.token)).send({ score: 2 })).status).toBe(409);
  });

  test('удаление последней рецензии возвращает работу в статус «подана»', async () => {
    const { body } = await review(reviewer.token);
    expect((await api().delete(`/api/reviews/${body.id}`).set(auth(reviewer.token))).status).toBe(200);
    const updated = await api().get(`/api/papers/${paper.id}`).set(auth(author.token));
    expect(updated.body.status).toBe('submitted');
  });

  test('рецензент видит только свои рецензии', async () => {
    await review(reviewer.token);
    await review(reviewer2.token);
    const res = await api().get('/api/reviews').set(auth(reviewer.token));
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].paper.title).toBe(paper.title);
    expect((await api().get('/api/reviews').set(auth(author.token))).status).toBe(403);
  });
});
