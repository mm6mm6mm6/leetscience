# LeetScience – платформа для создания и публикации научных работ

Курсовой проект по дисциплине «Интернет-технологии и веб-программирование».
Студент: Фомичёв М. А., вариант № 86.

Рабочая версия: **https://bsuir.study**.

Автор готовит научную работу и подаёт её на рецензию. Рецензенты оценивают её, а автор не видит их имён; редакция принимает решение, возвращает работу на доработку и публикует работу в выпуске журнала с присвоением DOI. Рецензенты общаются в чате в реальном времени.

Роли: `author` (по умолчанию при регистрации), `reviewer`, `admin` (редакция).

Жизненный цикл работы: `draft` → `submitted` → `under_review` → `accepted` / `rejected` / `revision`; `revision` → `submitted` (новый раунд, текст сохраняется как версия); `accepted` → `published`.

Стек: Node.js 22, Express 5, Zod, multer, helmet, express-rate-limit, Socket.IO 4, MongoDB 7, Mongoose 9, JWT, bcrypt, React 19, Vite 8, axios, CodeMirror, react-markdown, KaTeX, Docker, Docker Compose, Nginx, Caddy.

## Запуск в Docker

```bash
cp -n .env.example .env                      # задать JWT_SECRET
docker compose up --build -d
docker compose exec backend npm run seed     # тестовые пользователи и работы
```

- клиент: http://localhost;
- API: http://localhost:3000, через Nginx – http://localhost/api/;
- проверка: http://localhost:3000/health;
- остановка: `docker compose down`, вместе с данными – `docker compose down -v`.

Пользователи после `seed`: `admin@leetscience.org` / `admin123`, `author@leetscience.org` / `author123`, `reviewer@leetscience.org` / `reviewer123`.

## Запуск для разработки

```bash
docker compose -f docker-compose.dev.yml up -d   # MongoDB на порту 27018
npm install
cp -n .env.example .env
npm run seed
npm run dev                                      # сервер на http://localhost:3000
npm test                                         # тесты API (Jest, supertest, MongoDB в памяти)

cd client
npm install
cp -n .env.example .env                          # VITE_API_URL=http://localhost:3000/api
npm run dev                                      # клиент на http://localhost:5173
```

## API

Все маршруты под префиксом `/api`. Ошибки приходят в виде `{ "error": "…", "details": [{ "field", "message" }] }`.

| Метод и путь | Описание | Доступ |
|---|---|---|
| `POST /auth/register`, `POST /auth/login` | регистрация (author или reviewer) и вход, ответ с JWT | все, не более 20 попыток за 15 мин |
| `GET /auth/me`, `PATCH /auth/me` | профиль, смена имени и пароля | вход |
| `GET /users`, `GET/PATCH/DELETE /users/:id` | пользователи и их роли | admin |
| `GET /papers?search=&keyword=&status=&issue=&mine=&sort=&page=&limit=` | список с поиском, фильтрами и страницами | все (видимость по роли) |
| `GET /papers/ranking` | рейтинг опубликованных работ | все |
| `GET /papers/:id` | работа со средней оценкой | все (видимость по роли) |
| `POST /papers`, `PATCH /papers/:id`, `DELETE /papers/:id` | создание; изменение и удаление черновика | author, admin |
| `POST /papers/:id/submit`, `POST /papers/:id/withdraw` | подать на рецензию, отозвать | автор работы |
| `POST /papers/:id/decision` | принять, отклонить или вернуть на доработку `{ decision, comment }` | admin |
| `GET /papers/:id/versions`, `GET /papers/:id/versions/:number` | версии рукописи | по статусу работы |
| `POST /uploads` | загрузка рисунка (PNG, JPEG, GIF, WebP до 5 МБ) | author, admin |
| `POST /papers/:id/publish` | опубликовать в выпуске `{ issueId }`, присвоить DOI | admin |
| `GET /papers/:id/reviews` | рецензии работы, имена рецензентов скрыты | по статусу работы |
| `POST /papers/:id/reviews` | написать рецензию | reviewer |
| `GET /reviews`, `GET/PATCH/DELETE /reviews/:id` | свои рецензии (admin – все) | reviewer, admin |
| `GET /issues`, `GET /issues/:id` | выпуски журнала и их работы | все |
| `POST /issues`, `PATCH/DELETE /issues/:id`, `POST /issues/:id/publish` | управление выпусками | admin |
| `GET /stats/summary`, `GET /stats` | открытая сводка, статистика редакции | все, admin |
| `GET /health` (без `/api`) | состояние сервера и связи с MongoDB | все |

Чат (Socket.IO, путь `/socket.io`, токен в `auth.token`): при подключении приходит `history` – последние 50 сообщений из MongoDB; события `chat message`, `typing`, `stop typing`, `user joined`, `user left`, `online`, `chat error`.

## Структура

```
app.js                 # Express: helmet, cors, JSON, маршруты /api, /health, обработка ошибок
server.js              # HTTP-сервер, Socket.IO, подключение к MongoDB
config.js              # настройки из .env
models/                # User, Paper, Review, Issue, Message
validators/            # схемы Zod для тел, параметров и строк запроса
controllers/           # auth, users, papers, reviews, issues, stats
routes/index.js        # все маршруты API с проверкой входа, ролей и данных
middleware/            # auth (JWT, роли), validate (Zod), errors
socket/chat.js         # чат рецензентов с историей
seed.js                # тестовые данные
tests/                 # тесты API на Jest и supertest
client/                # React-клиент (Vite), Dockerfile и nginx.conf
Dockerfile             # образ backend
docker-compose.yml     # mongo, backend, frontend
docker-compose.dev.yml # только MongoDB для разработки
docker-compose.prod.yml# сервер: Caddy с HTTPS, наружу только 80 и 443
deploy/                # Caddyfile, выкладка deploy.sh, ночные резервные копии
```

## Развёртывание на сервере

```bash
# на сервере в /opt/leetscience/.env: JWT_SECRET, DOMAIN, DEMO_KEY
sh deploy/deploy.sh root@<адрес сервера>   # git archive → сервер → docker compose up --build
```

На сервере `npm run seed` выдаёт тестовым учётным записям случайные пароли и выводит их один раз. Быстрый вход в тестовые учётные записи открывается только по ссылке `/login?demo=<DEMO_KEY>`.
