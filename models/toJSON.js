// Общий вид документов в ответах API: id вместо _id, без служебного __v
module.exports = function toJSON(schema, { hide = [] } = {}) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: (doc, ret) => {
      ret.id = ret._id.toString();
      delete ret._id;
      for (const field of hide) delete ret[field];
      return ret;
    }
  });
};
