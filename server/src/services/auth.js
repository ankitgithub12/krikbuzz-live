import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { ApiError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { key, redis } from '../lib/redis.js';

const ALGORITHM = 'HS256';
/** Compared against when the email is unknown, so both cases take equally long. */
const DUMMY_HASH = bcrypt.hashSync(randomUUID(), config.BCRYPT_ROUNDS);

const publicUser = ({ id, email, name, role, createdAt }) => ({ id, email, name, role, createdAt });

/** A password change makes every earlier token stale. */
const passwordVersion = (user) => user.passwordChangedAt?.getTime() ?? 0;

export const session = (user) => ({
  token: jwt.sign({ pv: passwordVersion(user) }, config.JWT_SECRET, {
    algorithm: ALGORITHM,
    subject: user.id,
    jwtid: randomUUID(),
    expiresIn: config.JWT_EXPIRES_IN,
  }),
  user: publicUser(user),
});

export async function signup({ email, password, name }) {
  const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);
  try {
    return session(await prisma.user.create({ data: { email, name, passwordHash } }));
  } catch (error) {
    if (error.code === 'P2002') throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
    throw error;
  }
}

export async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !matches) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  return session(user);
}

export async function authenticate(token) {
  const invalid = new ApiError(401, 'INVALID_TOKEN', 'Your session has ended. Log in again.');
  let claims;
  try {
    claims = jwt.verify(token, config.JWT_SECRET, { algorithms: [ALGORITHM] });
  } catch {
    throw invalid;
  }
  const [revoked, user] = await Promise.all([
    redis.exists(key('revoked', claims.jti)),
    prisma.user.findUnique({ where: { id: claims.sub } }),
  ]);
  if (revoked || !user || (claims.pv ?? 0) !== passwordVersion(user)) throw invalid;
  return { user: publicUser(user), claims };
}

/** JWTs cannot be recalled, so remember logged-out ones until they expire. */
export async function logout({ jti, exp }) {
  const seconds = Math.ceil(exp - Date.now() / 1000);
  if (seconds > 0) await redis.set(key('revoked', jti), '1', 'EX', seconds);
}
