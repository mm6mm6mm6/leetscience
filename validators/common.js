const { z } = require('zod');

// Стандартные сообщения Zod на русском языке
z.config(z.locales.ru());

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Некорректный идентификатор');
const idParams = z.object({ id: objectId });

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
};

const nonEmpty = (schema) => schema.refine((obj) => Object.keys(obj).length > 0, 'Нет полей для изменения');

module.exports = { z, objectId, idParams, pagination, nonEmpty };
