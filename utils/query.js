const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Постраничная выдача: { items, total, page, limit, pages }
const paginate = async (model, filter, { page, limit, sort = { createdAt: -1 }, populate = [], select }) => {
  let query = model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit);
  if (select) query = query.select(select);
  for (const p of populate) query = query.populate(p);
  const [items, total] = await Promise.all([query, model.countDocuments(filter)]);
  return { items, total, page, limit, pages: Math.ceil(total / limit) };
};

module.exports = { escapeRegex, paginate };
