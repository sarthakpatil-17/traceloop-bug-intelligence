const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');

const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');

const ALLOWED_MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const expectedMime = ALLOWED_MIME_BY_EXT[ext];
  if (!expectedMime || file.mimetype !== expectedMime) {
    return cb(
      new ApiError(400, 'File extension and MIME type must match an allowed image format (PNG, JPEG, or WebP)'),
      false
    );
  }
  return cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxUploadSizeMb * 1024 * 1024,
    files: 1,
  },
});

const hasMatchingMagicBytes = (buffer, mimetype) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return false;
  }

  if (mimetype === 'image/png') {
    const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return pngSig.every((byte, idx) => buffer[idx] === byte);
  }

  if (mimetype === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimetype === 'image/webp') {
    const riff = buffer.subarray(0, 4).toString('ascii') === 'RIFF';
    const webp = buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    return riff && webp;
  }

  return false;
};

/**
 * Verifies magic bytes before writing uploaded image to disk with a randomized filename.
 */
const persistValidatedUpload = async (req, _res, next) => {
  try {
    if (!req.file) {
      return next();
    }

    if (!hasMatchingMagicBytes(req.file.buffer, req.file.mimetype)) {
      return next(
        new ApiError(
          400,
          'Uploaded file content does not match an allowed image signature (PNG, JPEG, or WebP)'
        )
      );
    }

    await fs.promises.mkdir(UPLOAD_DIR, { recursive: true });

    const extMap = {
      'image/png': '.png',
      'image/jpeg': '.jpg',
      'image/webp': '.webp',
    };
    const safeExt = extMap[req.file.mimetype];
    const filename = `${crypto.randomUUID()}${safeExt}`;
    const targetPath = path.join(UPLOAD_DIR, filename);

    await fs.promises.writeFile(targetPath, req.file.buffer);

    req.validatedAttachment = {
      filename,
      originalName: path.basename(req.file.originalname).slice(0, 120),
      mimetype: req.file.mimetype,
      size: req.file.size,
      url: `/uploads/${filename}`,
    };

    return next();
  } catch (err) {
    return next(err);
  }
};

const removeUploadedFile = async (filename) => {
  if (!filename) return;
  const safeName = path.basename(filename);
  const fullPath = path.join(UPLOAD_DIR, safeName);
  try {
    await fs.promises.unlink(fullPath);
  } catch {
    // Ignore missing file on cleanup
  }
};

module.exports = {
  UPLOAD_DIR,
  upload,
  persistValidatedUpload,
  removeUploadedFile,
  hasMatchingMagicBytes,
};
