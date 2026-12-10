const { z, pagination, nonEmpty } = require('./common');
const { ROLES } = require('../models/User');

const list = z.object({
  role: z.enum(ROLES).optional(),
  search: z.string().trim().max(100).optional(),
  ...pagination
});

const update = nonEmpty(z.object({
  role: z.enum(ROLES).optional(),
  name: z.string().trim().min(1).max(100).optional(),
  affiliation: z.string().trim().max(200).optional()
}));

module.exports = { list, update };
