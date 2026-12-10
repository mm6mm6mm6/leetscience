const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { uploadDir } = require('../config');
const { HttpError, badRequest } = require('../utils/httpError');

// Только растровые изображения: SVG может содержать скрипты
const TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp' };
const MAX_SIZE = 5 * 1024 * 1024;

fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    // Случайное имя: исходное имя файла от пользователя на диск не попадает
    filename: (req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + TYPES[file.mimetype])
  }),
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter: (req, file, cb) => cb(TYPES[file.mimetype] ? null : badRequest('Можно загрузить PNG, JPEG, GIF или WebP'), true)
}).single('file');

// Ошибки multer – в общий формат ответов API
const receive = (req, res, next) => upload(req, res, (err) => {
  if (!err) return next();
  if (err.code === 'LIMIT_FILE_SIZE') return next(new HttpError(413, 'Файл больше 5 МБ'));
  if (err instanceof multer.MulterError) return next(badRequest('Ожидается один файл в поле file'));
  next(err);
});

const create = (req, res) => {
  if (!req.file) throw badRequest('Файл не передан');
  res.status(201).json({ url: `/api/uploads/${path.basename(req.file.filename)}`, size: req.file.size });
};

module.exports = { receive, create };
