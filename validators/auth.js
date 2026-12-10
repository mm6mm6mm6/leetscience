const { z, nonEmpty } = require('./common');

const password = z.string().min(6, 'Пароль не короче 6 символов').max(100);
const name = z.string().trim().min(1, 'Укажите имя').max(100);
const affiliation = z.string().trim().max(200);

const register = z.object({
  email: z.email('Некорректный email').trim().toLowerCase(),
  password,
  name,
  affiliation: affiliation.optional(),
  // Администратор не регистрируется сам, роль выдаёт другой администратор
  role: z.enum(['author', 'reviewer']).default('author')
});

const login = z.object({
  email: z.email('Некорректный email').trim().toLowerCase(),
  password: z.string().min(1, 'Укажите пароль')
});

const updateMe = nonEmpty(z.object({
  name: name.optional(),
  affiliation: affiliation.optional(),
  password: password.optional(),
  currentPassword: z.string().optional()
})).refine((data) => !data.password || data.currentPassword, {
  message: 'Для смены пароля укажите текущий пароль',
  path: ['currentPassword']
});

const demo = z.object({ key: z.string().min(1).max(200), email: z.email().trim().toLowerCase() });

module.exports = { register, login, updateMe, demo };
