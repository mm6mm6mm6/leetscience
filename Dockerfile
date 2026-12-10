# Образ backend: Express + Socket.IO на Node.js 22 (Mongoose 9 и Express 5 требуют Node 20+)
FROM mirror.gcr.io/library/node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# Сначала только манифесты: слой с node_modules пересобирается лишь при смене зависимостей
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .

# Папка рисунков принадлежит пользователю node; в compose на неё смонтирован том
RUN mkdir -p uploads && chown node:node uploads

# Приложение работает не от root
USER node

EXPOSE 3000
CMD ["node", "server.js"]
