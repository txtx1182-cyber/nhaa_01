import { SarvamApiError } from '../services/sarvamService.js';

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof SarvamApiError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
  }

  if (err?.name === 'MulterError') {
    return res.status(400).json({
      error: `Audio upload error: ${err.message}`,
      code: 'UPLOAD_ERROR',
    });
  }

  if (err?.name === 'ZodError') {
    return res.status(400).json({
      error: 'Validation failed.',
      details: err.errors?.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
  }

  console.error('[NHAA Error]', err);
  const status = err.statusCode || 500;
  return res.status(status).json({
    error: status >= 500 ? 'Internal server error.' : err.message,
  });
}
