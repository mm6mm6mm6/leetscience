// Проверка входящих данных схемами Zod. Разобранные значения кладутся в req.valid,
// лишние поля отбрасываются, строки приводятся к нужным типам.
const validate = (schemas) => (req, res, next) => {
  req.valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (schemas[part]) req.valid[part] = schemas[part].parse(req[part] ?? {});
  }
  next();
};

module.exports = { validate };
