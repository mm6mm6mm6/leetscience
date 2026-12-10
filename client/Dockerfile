# Этап 1: сборка React-приложения
FROM mirror.gcr.io/library/node:22-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY . .
# Адрес API относительный: запросы идут на тот же nginx, он передаёт их backend
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# Этап 2: только статика и nginx, без Node.js и node_modules
FROM mirror.gcr.io/library/nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
