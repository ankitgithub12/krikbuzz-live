import { ZodError } from 'zod';
import { ApiError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

/** Prisma: no free database connection in time. */
const OVERLOADED = new Set(['P2024', 'P2028']);

const send = (res, status, code, message, details) =>
  res.status(status).json({ error: { code, message, ...(details && { details }) } });

export const apiNotFound = (req, res) => send(res, 404, 'NOT_FOUND', 'No such API endpoint.');

// Express recognises error handlers by their four arguments.
export function errorHandler(error, req, res, _next) {
  if (error instanceof ApiError) {
    if (error.details?.retryAfter) res.set('Retry-After', String(error.details.retryAfter));
    return send(res, error.status, error.code, error.message, error.details);
  }
  if (error instanceof ZodError) {
    const details = error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return send(res, 400, 'VALIDATION_ERROR', details[0]?.message ?? 'Invalid request.', details);
  }
  // Malformed or oversized JSON bodies, raised by express.json()
  if (error.expose && error.status >= 400 && error.status < 500) {
    return send(res, error.status, 'BAD_REQUEST', 'The request body could not be read.');
  }
  logger.error({ err: error, path: req.path }, 'request failed');
  if (OVERLOADED.has(error.code)) {
    res.set('Retry-After', '2');
    return send(res, 503, 'BUSY', 'The server is busy. Try again in a moment.');
  }
  return send(res, 500, 'INTERNAL_ERROR', 'Something went wrong on our side. Try again.');
}
