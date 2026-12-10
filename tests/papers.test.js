const { useDatabase, createUser, api, auth, createPaper, submitPaper, reviewData, createIssue } = require('./helpers');

useDatabase();

let author, other, reviewer, admin;
beforeEach(async () => {
  [author, other, reviewer, admin] = await Promise.all([
    createUser('author'), createUser('author'), createUser('reviewer'), createUser('admin')
  ]);
});

describe('Создание и видимость', () => {
  test('автор создаёт черновик, по умолчанию автор – он сам', async () => {
    const res = await api().post('/api/papers').set(auth(author.token)).send({ title: 'Работа без соавторов' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'draft', authors: [author.user.name], doi: null });
    expect(res.body.owner.id).toBe(author.user.id);
  });

  test('рецензент и гость не создают работы', async () => {
    expect((await api().post('/api/papers').set(auth(reviewer.token)).send({ title: 'Работа' })).status).toBe(403);
    expect((await api().post('/api/papers').send({ title: 'Работа' })).status).toBe(401);
  });

  test('валидация: короткое название и лишние ключевые слова', async () => {
    const res = await api().post('/api/papers').set(auth(author.token))
      .send({ title: 'А', keywords: Array.from({ length: 11 }, (_, i) => `k${i}`) });
    expect(res.status).toBe(400);
    expect(res.body.details.map((d) => d.field).sort()).toEqual(['keywords', 'title']);
  });

  test('чужой черновик не виден ни в списке, ни по ссылке', async () => {
    const paper = await createPaper(author.token);
    const list = await api().get('/api/papers').set(auth(other.token));
    expect(list.body.total).toBe(0);
    expect((await api().get(`/api/papers/${paper.id}`).set(auth(other.token))).status).toBe(404);
    expect((await api().get(`/api/papers/${paper.id}`)).status).toBe(404);
  });

  test('рецензент видит поданные работы, но не черновики', async () => {
    await createPaper(author.token, { title: 'Черновик автора' });
    await submitPaper(author.token, { title: 'Поданная работа' });
    const res = await api().get('/api/papers').set(auth(reviewer.token));
    expect(res.body.items.map((p) => p.title)).toEqual(['Поданная работа']);
  });

  test('поиск, фильтр «мои» и постраничная выдача', async () => {
    await createPaper(author.token, { title: 'Нейросети в рецензировании' });
    await createPaper(author.token, { title: 'Базы данных', keywords: ['mongodb'] });
    await createPaper(other.token, { title: 'Чужая работа' });
    const search = await api().get('/api/papers?search=нейро').set(auth(admin.token));
    expect(search.body.items).toHaveLength(1);
    const keyword = await api().get('/api/papers?keyword=MongoDB').set(auth(admin.token));
    expect(keyword.body.items).toHaveLength(1);
    const mine = await api().get('/api/papers?mine=true&limit=1').set(auth(author.token));
    expect(mine.body).toMatchObject({ total: 2, limit: 1, pages: 2 });
  });

  test('некорректный идентификатор – 400', async () => {
    expect((await api().get('/api/papers/123')).status).toBe(400);
  });
});

describe('Изменение и удаление', () => {
  test('автор правит свой черновик, чужой – нет', async () => {
    const paper = await createPaper(author.token);
    const own = await api().patch(`/api/papers/${paper.id}`).set(auth(author.token)).send({ title: 'Новое название' });
    expect(own.body.title).toBe('Новое название');
    // чужой черновик скрыт, поэтому 404
    expect((await api().patch(`/api/papers/${paper.id}`).set(auth(other.token)).send({ title: 'Взлом' })).status).toBe(404);
  });

  test('после подачи автор не может править работу', async () => {
    const paper = await submitPaper(author.token);
    const res = await api().patch(`/api/papers/${paper.id}`).set(auth(author.token)).send({ title: 'Поздняя правка' });
    expect(res.status).toBe(409);
  });

  test('пустое изменение – 400', async () => {
    const paper = await createPaper(author.token);
    expect((await api().patch(`/api/papers/${paper.id}`).set(auth(author.token)).send({})).status).toBe(400);
  });

  test('администратор удаляет работу вместе с рецензиями', async () => {
    const paper = await submitPaper(author.token);
    await api().post(`/api/papers/${paper.id}/reviews`).set(auth(reviewer.token)).send(reviewData());
    expect((await api().delete(`/api/papers/${paper.id}`).set(auth(admin.token))).status).toBe(200);
    const reviews = await api().get('/api/reviews').set(auth(admin.token));
    expect(reviews.body.total).toBe(0);
  });
});

describe('Жизненный цикл работы', () => {
  test('отзыв поданной работы в черновик', async () => {
    const paper = await submitPaper(author.token);
    const res = await api().post(`/api/papers/${paper.id}/withdraw`).set(auth(author.token));
    expect(res.body.status).toBe('draft');
  });

  test('нельзя принять работу без рецензий', async () => {
    const paper = await submitPaper(author.token);
    const res = await api().post(`/api/papers/${paper.id}/decision`).set(auth(admin.token)).send({ decision: 'accepted' });
    expect(res.status).toBe(409);
  });

  test('решение принимает только администратор', async () => {
    const paper = await submitPaper(author.token);
    const res = await api().post(`/api/papers/${paper.id}/decision`).set(auth(author.token)).send({ decision: 'accepted' });
    expect(res.status).toBe(403);
  });

  test('подача → рецензия → принятие → публикация с DOI', async () => {
    const paper = await submitPaper(author.token);
    await api().post(`/api/papers/${paper.id}/reviews`).set(auth(reviewer.token)).send(reviewData({ score: 9 }));

    const accepted = await api().post(`/api/papers/${paper.id}/decision`).set(auth(admin.token))
      .send({ decision: 'accepted', comment: 'Принять' });
    expect(accepted.body).toMatchObject({ status: 'accepted', decisionComment: 'Принять', reviewsCount: 1, averageScore: 9 });

    const issue = await createIssue({ volume: 2, number: 3 });
    const published = await api().post(`/api/papers/${paper.id}/publish`).set(auth(admin.token)).send({ issueId: issue.id });
    expect(published.status).toBe(200);
    expect(published.body.status).toBe('published');
    expect(published.body.doi).toBe('10.5555/leetsci.2026.2.3.001');
    expect(published.body.issue.number).toBe(3);

    // опубликованную работу и её рецензии видит гость, имя рецензента скрыто
    expect((await api().get(`/api/papers/${paper.id}`)).status).toBe(200);
    const reviews = await api().get(`/api/papers/${paper.id}/reviews`);
    expect(reviews.body[0].reviewer).toEqual({ name: 'Рецензент 1' });
  });

  test('нельзя публиковать в вышедший выпуск и неодобренную работу', async () => {
    const issue = await createIssue({ status: 'published' });
    const draft = await createPaper(author.token);
    const res = await api().post(`/api/papers/${draft.id}/publish`).set(auth(admin.token)).send({ issueId: issue.id });
    expect(res.status).toBe(409);
  });

  test('рейтинг включает только опубликованные работы', async () => {
    const paper = await submitPaper(author.token);
    await api().post(`/api/papers/${paper.id}/reviews`).set(auth(reviewer.token)).send(reviewData());
    expect((await api().get('/api/papers/ranking')).body).toEqual([]);
  });
});
