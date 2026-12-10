const { z, objectId, pagination, nonEmpty } = require('./common');
const { VERDICTS } = require('../models/Review');

const fields = {
  score: z.number().int().min(1, 'Оценка от 1 до 10').max(10, 'Оценка от 1 до 10'),
  verdict: z.enum(VERDICTS),
  comment: z.string().trim().min(10, 'Комментарий не короче 10 символов').max(5000)
};

const create = z.object(fields);
const update = nonEmpty(z.object({
  score: fields.score.optional(),
  verdict: fields.verdict.optional(),
  comment: fields.comment.optional()
}));
const list = z.object({ paper: objectId.optional(), ...pagination });
const paperParams = z.object({ paperId: objectId });

module.exports = { create, update, list, paperParams };
