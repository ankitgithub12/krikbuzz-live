import { createHash, createPublicKey, randomBytes, randomUUID, verify } from 'node:crypto';
import bcrypt from 'bcrypt';
import { config } from '../config.js';
import { containsAbuse } from '../domain/wordFilter.js';
import { ApiError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { session } from './auth.js';

const RESET_MINUTES = 30;
const hashOf = (token) => createHash('sha256').update(token).digest('hex');
const mailReady = () => Boolean(config.RESEND_API_KEY && config.MAIL_FROM);
/** In development the link is written to the log, so the flow can be tried without a mail service. */
export const canReset = () => mailReady() || config.NODE_ENV === 'development';

async function send(to, link) {
  if (!mailReady()) {
    logger.info({ link }, 'password reset link (no mail service configured)');
    return;
  }
  const res = await fetch(config.MAIL_API_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: config.MAIL_FROM,
      to: [to],
      subject: 'Reset your Krikbuzz Live password',
      text: `Open this link within ${RESET_MINUTES} minutes to choose a new password:\n\n${link}\n\nIf you did not ask for this, ignore this email.`,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`mail service answered ${res.status}`);
}

export async function requestReset(email) {
  if (!canReset()) throw new ApiError(503, 'RESET_UNAVAILABLE', 'Password reset emails are not set up on this server.');
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return;
  const token = randomBytes(32).toString('base64url');
  await prisma.passwordReset.create({
    data: { tokenHash: hashOf(token), userId: user.id, expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000) },
  });
  // The link uses the configured address, never the request's Host header.
  const link = `${config.APP_URL ?? config.CORS_ORIGIN[0]}/reset-password?token=${token}`;
  // Not awaited: the reply must not take longer when the account exists.
  send(user.email, link).catch((error) => logger.error({ err: error.message }, 'reset email not sent'));
}

export async function resetPassword({ token, password }) {
  const tokenHash = hashOf(token);
  const { count } = await prisma.passwordReset.updateMany({
    where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (count === 0) throw new ApiError(400, 'RESET_EXPIRED', 'This link has expired or was already used. Ask for a new one.');
  const { userId } = await prisma.passwordReset.findUnique({ where: { tokenHash } });
  const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);
  await prisma.passwordReset.deleteMany({ where: { userId, usedAt: null } });
  return session(await prisma.user.update({ where: { id: userId }, data: { passwordHash, passwordChangedAt: new Date() } }));
}

const PROVIDERS = {
  google: {
    clientId: () => config.GOOGLE_CLIENT_ID,
    keys: () => config.GOOGLE_JWKS_URL,
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
  },
  apple: {
    clientId: () => config.APPLE_CLIENT_ID,
    keys: () => config.APPLE_JWKS_URL,
    issuers: ['https://appleid.apple.com'],
  },
};

export const providerIds = () => Object.fromEntries(Object.entries(PROVIDERS).map(([name, p]) => [name, p.clientId() ?? null]));

/** Check an OpenID Connect ID token: signature, issuer, audience, expiry and a verified email. */
async function verifyIdToken(provider, idToken) {
  const invalid = new ApiError(401, 'INVALID_ID_TOKEN', 'That sign-in could not be verified. Try again.');
  const { clientId, keys, issuers } = PROVIDERS[provider];
  if (!clientId()) throw new ApiError(503, 'PROVIDER_UNAVAILABLE', 'That sign-in is not set up on this server.');
  try {
    const [head, body, signature] = idToken.split('.');
    const header = JSON.parse(Buffer.from(head, 'base64url'));
    const claims = JSON.parse(Buffer.from(body, 'base64url'));
    if (header.alg !== 'RS256') throw invalid;
    const jwks = await (await fetch(keys(), { signal: AbortSignal.timeout(5000) })).json();
    const jwk = jwks.keys.find((k) => k.kid === header.kid);
    const signed = jwk && verify('RSA-SHA256', Buffer.from(`${head}.${body}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url'));
    const verified = claims.email_verified === true || claims.email_verified === 'true';
    if (!signed || !issuers.includes(claims.iss) || claims.aud !== clientId() || !(claims.exp > Date.now() / 1000) || !claims.email || !verified) {
      throw invalid;
    }
    return claims;
  } catch {
    throw invalid;
  }
}

const displayName = (name, email) => {
  const candidate = String(name || email.split('@')[0]).trim().slice(0, 40);
  return candidate.length >= 2 && !containsAbuse(candidate) ? candidate : 'Cricket Fan';
};
const unusablePassword = () => bcrypt.hash(randomUUID(), config.BCRYPT_ROUNDS);

export async function signInWith({ provider, idToken }) {
  const claims = await verifyIdToken(provider, idToken);
  const email = claims.email.toLowerCase();
  try {
    return await findOrCreate(provider, email, claims.name);
  } catch (error) {
    if (error.code !== 'P2002') throw error;
    return findOrCreate(provider, email, claims.name); // another tab created it first
  }
}

async function findOrCreate(provider, email, name) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return session(await prisma.user.create({
      data: { email, name: displayName(name, email), passwordHash: await unusablePassword(), oauthProvider: provider },
    }));
  }
  if (user.oauthProvider) return session(user);
  // Sign-up does not verify addresses, so whoever chose this password may not own it.
  return session(await prisma.user.update({
    where: { id: user.id },
    data: { oauthProvider: provider, passwordHash: await unusablePassword(), passwordChangedAt: new Date() },
  }));
}
