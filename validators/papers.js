const { z, objectId, pagination, nonEmpty } = require('./common');
const { STATUSES } = require('../models/Paper');

const fields = {
  title: z.string().trim().min(3, 'Название не короче 3 символов').max(300, 'Название не длиннее 300 символов'),
  abstract: z.string().trim().max(5000, 'Аннотация не длиннее 5000 символов'),
  authors: z.array(z.string().trim().min(1).max(100)).min(1, 'Укажите хотя бы одного автора').max(20),
  keywords: z.array(z.string().trim().min(1).max(50)).max(10, 'Не больше 10 ключевых слов'),
  pagesCount: z.number().int().min(1).max(1000),
  body: z.string().max(200000, 'Текст работы не длиннее 200 000 символов')
};

const create = z.object({
  title: fields.title,
  abstract: fields.abstract.default(''),
  authors: fields.authors.optional(),
  keywords: fields.keywords.default([]),
  pagesCount: fields.pagesCount.default(1),
  body: fields.body.default('')
});

const update = nonEmpty(z.object({
  title: fields.title.optional(),
  abstract: fields.abstract.optional(),
  authors: fields.authors.optional(),
  keywords: fields.keywords.optional(),
  pagesCount: fields.pagesCount.optional(),
  body: fields.body.optional()
}));

const list = z.object({
  search: z.string().trim().max(100).optional(),
  keyword: z.string().trim().toLowerCase().max(50).optional(),
  status: z.enum(STATUSES).optional(),
  issue: objectId.optional(),
  mine: z.stringbool().optional(),
  sort: z.enum(['new', 'old', 'title']).default('new'),
  ...pagination
});

const decision = z.object({
  decision: z.enum(['accepted', 'rejected', 'revision']),
  comment: z.string().trim().max(2000).default('')
});

const publish = z.object({ issueId: objectId });
const versionParams = z.object({ id: objectId, number: z.coerce.number().int().min(1) });

module.exports = { create, update, list, decision, publish, versionParams };
