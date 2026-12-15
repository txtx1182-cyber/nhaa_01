import multer from 'multer';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
  'application/octet-stream',
]);

export const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB max per audio turn
  },
  fileFilter: (req, file, cb) => {
    const baseMime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (ALLOWED_AUDIO_MIMES.has(baseMime) || baseMime.startsWith('audio/')) {
      return cb(null, true);
    }
    const err = new Error(`Unsupported audio MIME type: ${file.mimetype}`);
    err.statusCode = 400;
    return cb(err);
  },
});
