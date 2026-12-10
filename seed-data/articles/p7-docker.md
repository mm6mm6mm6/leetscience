## Проблема

`FROM node:22` – и образ весит больше гигабайта. Он дольше качается на сервер, дольше собирается в CI, а внутри лежат компилятор, git и куча утилит, которые в работе не нужны, зато расширяют поверхность атаки.

## Базовый образ

![Размер образа Node.js-сервиса в зависимости от базового образа](/api/uploads/seed-docker-size.png)

## Многоэтапная сборка

```dockerfile
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

FROM gcr.io/distroless/nodejs22-debian12
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
CMD ["server.js"]
```

## TODO

- сравнить время холодного старта;
- distroless без shell: как отлаживать;
- `.dockerignore` – показать, сколько он экономит.
