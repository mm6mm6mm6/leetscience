import axios from 'axios';

export const TOKEN_KEY = 'leetscience.token';

const http = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', timeout: 10000 });

http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Истёкший или отозванный токен: контекст входа сбрасывает пользователя
http.interceptors.response.use(undefined, (error) => {
  if (error.response?.status === 401 && error.config.headers.Authorization) {
    window.dispatchEvent(new Event('auth:expired'));
  }
  return Promise.reject(error);
});

const data = (promise) => promise.then((res) => res.data);

export const authApi = {
  login: (body) => data(http.post('/auth/login', body)),
  demo: (body) => data(http.post('/auth/demo', body)),
  register: (body) => data(http.post('/auth/register', body)),
  me: () => data(http.get('/auth/me')),
  updateMe: (body) => data(http.patch('/auth/me', body))
};

export const papersApi = {
  list: (params, signal) => data(http.get('/papers', { params, signal })),
  get: (id) => data(http.get(`/papers/${id}`)),
  ranking: () => data(http.get('/papers/ranking')),
  create: (body) => data(http.post('/papers', body)),
  update: (id, body) => data(http.patch(`/papers/${id}`, body)),
  remove: (id) => data(http.delete(`/papers/${id}`)),
  submit: (id) => data(http.post(`/papers/${id}/submit`)),
  withdraw: (id) => data(http.post(`/papers/${id}/withdraw`)),
  decide: (id, body) => data(http.post(`/papers/${id}/decision`, body)),
  publish: (id, issueId) => data(http.post(`/papers/${id}/publish`, { issueId })),
  versions: (id) => data(http.get(`/papers/${id}/versions`)),
  version: (id, number) => data(http.get(`/papers/${id}/versions/${number}`))
};

// Рисунок к статье: возвращает { url }
export const uploadImage = (file) => {
  const form = new FormData();
  form.append('file', file);
  return data(http.post('/uploads', form));
};

export const reviewsApi = {
  forPaper: (paperId) => data(http.get(`/papers/${paperId}/reviews`)),
  create: (paperId, body) => data(http.post(`/papers/${paperId}/reviews`, body)),
  list: (params) => data(http.get('/reviews', { params })),
  update: (id, body) => data(http.patch(`/reviews/${id}`, body)),
  remove: (id) => data(http.delete(`/reviews/${id}`))
};

export const issuesApi = {
  list: (params) => data(http.get('/issues', { params })),
  get: (id) => data(http.get(`/issues/${id}`)),
  create: (body) => data(http.post('/issues', body)),
  update: (id, body) => data(http.patch(`/issues/${id}`, body)),
  remove: (id) => data(http.delete(`/issues/${id}`)),
  publish: (id) => data(http.post(`/issues/${id}/publish`))
};

export const usersApi = {
  list: (params) => data(http.get('/users', { params })),
  update: (id, body) => data(http.patch(`/users/${id}`, body)),
  remove: (id) => data(http.delete(`/users/${id}`))
};

export const statsApi = {
  summary: () => data(http.get('/stats/summary')),
  admin: () => data(http.get('/stats'))
};

export const isCanceled = (error) => axios.isCancel(error);

export function errorMessage(error) {
  if (error.response) {
    const { status, data: body } = error.response;
    if (body?.error) return body.error;
    return status >= 500 ? 'Ошибка сервера, попробуйте позже' : `Запрос отклонён (${status})`;
  }
  if (error.code === 'ECONNABORTED') return 'Сервер не ответил за 10 секунд';
  return 'Нет связи с сервером';
}

// Ошибки полей из ответа 400: { title: 'Название не короче 3 символов', … }
export const fieldErrors = (error) =>
  Object.fromEntries((error.response?.data?.details ?? []).map((d) => [d.field, d.message]));
