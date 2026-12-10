const { z, nonEmpty } = require('./common');

const fields = {
  year: z.number().int().min(2000).max(2100),
  volume: z.number().int().min(1),
  number: z.number().int().min(1),
  title: z.string().trim().min(3, 'Название не короче 3 символов').max(200),
  description: z.string().trim().max(2000)
};

const create = z.object({ ...fields, description: fields.description.default('') });
const update = nonEmpty(z.object({
  year: fields.year.optional(),
  volume: fields.volume.optional(),
  number: fields.number.optional(),
  title: fields.title.optional(),
  description: fields.description.optional()
}));
const list = z.object({
  status: z.enum(['open', 'published']).optional(),
  year: z.coerce.number().int().optional()
});

module.exports = { create, update, list };
