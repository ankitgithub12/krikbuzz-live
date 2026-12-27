import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { ApiError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { enforceRateLimit } from '../lib/rateLimit.js';
import { requireAuth } from '../middleware/auth.js';
import { isPushEndpoint, publicKey } from '../services/push.js';

const endpoint = z.string().max(1000);
const subscribeBody = z.object({
  endpoint,
  reminders: z.boolean().optional(),
  wickets: z.boolean().optional(),
  ranks: z.boolean().optional(),
});
/** Phone, laptop and a few spares. More would let one account slow everyone's alerts. */
const MAX_PER_FAN = 5;
const choices = ({ reminders, wickets, ranks }) => ({ reminders, wickets, ranks });

export const pushRouter = Router();

pushRouter.get('/key', (req, res) => res.json({ publicKey: publicKey() }));

pushRouter.post('/subscribe', requireAuth, async (req, res) => {
  const body = subscribeBody.parse(req.body);
  if (!isPushEndpoint(body.endpoint)) throw new ApiError(400, 'INVALID_ENDPOINT', 'That browser push service is not supported.');
  const saved = await prisma.pushSubscription.upsert({
    where: { endpoint: body.endpoint },
    create: { endpoint: body.endpoint, userId: req.user.id, ...choices(body) },
    update: { userId: req.user.id, pending: null, ...choices(body) },
  });
  const extra = await prisma.pushSubscription.findMany({
    where: { userId: req.user.id, endpoint: { not: body.endpoint } },
    skip: MAX_PER_FAN - 1,
    select: { endpoint: true },
  });
  if (extra.length > 0) {
    await prisma.pushSubscription.deleteMany({ where: { endpoint: { in: extra.map((s) => s.endpoint) } } });
  }
  res.status(201).json(choices(saved));
});

pushRouter.post('/unsubscribe', requireAuth, async (req, res) => {
  const body = z.object({ endpoint }).parse(req.body);
  await prisma.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, userId: req.user.id } });
  res.status(204).end();
});

/** Called by the service worker. The endpoint is a secret only that browser knows. */
pushRouter.post('/latest', async (req, res) => {
  await enforceRateLimit(`push:${req.ip}`, { limit: config.AUTH_ATTEMPTS_PER_MINUTE, windowMs: 60_000 });
  const body = z.object({ endpoint }).parse(req.body);
  const row = await prisma.pushSubscription.findUnique({ where: { endpoint: body.endpoint }, select: { pending: true } });
  res.json({ notification: row?.pending ?? null });
});
