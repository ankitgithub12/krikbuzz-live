import { ApiError } from '../lib/errors.js';
import { authenticate } from '../services/auth.js';

const bearer = (req) => req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];

export async function requireAuth(req, res, next) {
  const token = bearer(req);
  if (!token) throw new ApiError(401, 'UNAUTHENTICATED', 'Log in to continue.');
  Object.assign(req, await authenticate(token));
  next();
}

export async function optionalAuth(req, res, next) {
  if (bearer(req)) await requireAuth(req, res, next);
  else next();
}

/** The role comes from the database row loaded by requireAuth, never from the client. */
export function requireAdmin(req, res, next) {
  if (req.user.role !== 'ADMIN') throw new ApiError(403, 'FORBIDDEN', 'Only admins can do this.');
  next();
}
