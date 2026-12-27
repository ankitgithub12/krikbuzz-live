import { Router } from 'express';
import { z } from 'zod';
import { MAX_BALL_INTERVAL_MS } from '../config.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { getOverview, listUsers, removeMessage, setBallSpeed, setMuted } from '../services/admin.js';

const usersQuery = z.object({ search: z.string().trim().max(100).default('') });
const muteBody = z.object({ muted: z.boolean() });
const speedBody = z.object({ ballIntervalMs: z.number().int().min(1000).max(MAX_BALL_INTERVAL_MS).nullable() });

export const adminRouter = Router();
// Every route below needs an admin, so none can be added without the check.
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/matches/:matchId/overview', async (req, res) => res.json(await getOverview(req.params.matchId)));

adminRouter.get('/users', async (req, res) => res.json({ users: await listUsers(usersQuery.parse(req.query).search) }));

adminRouter.put('/users/:userId/mute', async (req, res) => {
  const { muted } = muteBody.parse(req.body);
  await setMuted(req.params.userId, muted);
  res.json({ muted });
});

adminRouter.delete('/matches/:matchId/messages/:messageId', async (req, res) => {
  await removeMessage(req.params.matchId, req.params.messageId);
  res.json({ removed: true });
});

adminRouter.put('/matches/:matchId/speed', async (req, res) => {
  const { ballIntervalMs } = speedBody.parse(req.body);
  await setBallSpeed(req.params.matchId, ballIntervalMs);
  res.json({ ballIntervalMs });
});
