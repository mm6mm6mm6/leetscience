const { useDatabase, createUser, api, auth } = require('./helpers');

useDatabase();

const newUser = { email: 'new@test.by', password: 'secret123', name: 'Новый Автор' };

describe('Регистрация', () => {
  test('создаёт автора и сразу выдаёт токен', async () => {
    const res = await api().post('/api/auth/register').send(newUser);
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ email: 'new@test.by', role: 'author' });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  test('регистрирует рецензента по выбору', async () => {
    const res = await api().post('/api/auth/register').send({ ...newUser, role: 'reviewer' });
    expect(res.body.user.role).toBe('reviewer');
  });

  test('не даёт зарегистрироваться администратором', async () => {
    const res = await api().post('/api/auth/register').send({ ...newUser, role: 'admin' });
    expect(res.status).toBe(400);
  });

  test('отклоняет некорректные данные с перечнем полей', async () => {
    const res = await api().post('/api/auth/register').send({ email: 'bad', password: '1', name: '' });
    expect(res.status).toBe(400);
    expect(res.body.details.map((d) => d.field).sort()).toEqual(['email', 'name', 'password']);
  });

  test('возвращает 409 для занятого email', async () => {
    await api().post('/api/auth/register').send(newUser);
    const res = await api().post('/api/auth/register').send({ ...newUser, email: 'NEW@test.by' });
    expect(res.status).toBe(409);
  });
});

describe('Вход и профиль', () => {
  test('вход с верным паролем', async () => {
    await api().post('/api/auth/register').send(newUser);
    const res = await api().post('/api/auth/login').send({ email: newUser.email, password: newUser.password });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
  });

  test('одинаковый ответ 401 для неверного пароля и неизвестного email', async () => {
    await api().post('/api/auth/register').send(newUser);
    const wrong = await api().post('/api/auth/login').send({ email: newUser.email, password: 'wrong123' });
    const unknown = await api().post('/api/auth/login').send({ email: 'nobody@test.by', password: 'wrong123' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error).toBe(unknown.body.error);
  });

  test('профиль без токена и с поддельным токеном – 401', async () => {
    expect((await api().get('/api/auth/me')).status).toBe(401);
    expect((await api().get('/api/auth/me').set(auth('fake.token.value'))).status).toBe(401);
  });

  test('токен удалённого пользователя не действует', async () => {
    const { user, token } = await createUser();
    await user.deleteOne();
    expect((await api().get('/api/auth/me').set(auth(token))).status).toBe(401);
  });

  test('смена имени и пароля с проверкой текущего пароля', async () => {
    const { token } = await createUser();
    const bad = await api().patch('/api/auth/me').set(auth(token)).send({ password: 'newpass123', currentPassword: 'wrong' });
    expect(bad.status).toBe(400);
    const ok = await api().patch('/api/auth/me').set(auth(token)).send({ name: 'Новое Имя', password: 'newpass123', currentPassword: 'secret123' });
    expect(ok.status).toBe(200);
    expect(ok.body.name).toBe('Новое Имя');
  });
});
