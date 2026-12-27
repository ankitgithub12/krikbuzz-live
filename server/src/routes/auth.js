import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { containsAbuse } from '../domain/wordFilter.js';
import { enforceRateLimit } from '../lib/rateLimit.js';
import { requireAuth } from '../middleware/auth.js';
import { canReset, providerIds, requestReset, resetPassword, signInWith } from '../services/account.js';
import { login, logout, signup } from '../services/auth.js';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));
// bcrypt ignores everything after 72 bytes
const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters for your password.')
  .refine((p) => Buffer.byteLength(p) <= 72, 'Use at most 72 characters for your password.');
const signupBody = z.object({
  email,
  password: newPassword,
  name: z
    .string()
    .trim()
    .min(2, 'Enter a name with at least 2 characters.')
    .max(40, 'Use at most 40 characters for your name.')
    .refine((n) => !containsAbuse(n), 'Choose a different name.'),
});
const loginBody = z.object({ email, password: z.string().min(1, 'Enter your password.').max(200) });

const limitByIp = async (req, res, next) => {
  await enforceRateLimit(`auth:${req.ip}`, { limit: config.AUTH_ATTEMPTS_PER_MINUTE, windowMs: 60_000 });
  next();
};

export const authRouter = Router();

authRouter.post('/signup', limitByIp, async (req, res) => {
  res.status(201).json(await signup(signupBody.parse(req.body)));
});

authRouter.post('/login', limitByIp, async (req, res) => {
  const credentials = loginBody.parse(req.body);
  await enforceRateLimit(`login:${req.ip}:${credentials.email}`, { limit: 10, windowMs: 60_000 }, 'Too many login attempts.');
  res.json(await login(credentials));
});

authRouter.get('/providers', (req, res) => res.json({ ...providerIds(), reset: canReset() }));

authRouter.post('/forgot', limitByIp, async (req, res) => {
  const body = z.object({ email }).parse(req.body);
  await enforceRateLimit(`forgot:${body.email}`, { limit: 3, windowMs: 15 * 60_000 }, 'Check your inbox, then try again later.');
  await requestReset(body.email);
  res.status(202).json({ ok: true });
});

authRouter.post('/reset', limitByIp, async (req, res) => {
  const body = z.object({ token: z.string().min(20).max(100), password: newPassword }).parse(req.body);
  res.json(await resetPassword(body));
});

authRouter.post('/oauth', limitByIp, async (req, res) => {
  const body = z.object({ provider: z.enum(['google', 'apple']), idToken: z.string().min(20).max(8000) }).parse(req.body);
  res.json(await signInWith(body));
});

authRouter.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

authRouter.post('/logout', requireAuth, async (req, res) => {
  await logout(req.claims);
  res.status(204).end();
});
