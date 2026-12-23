import { BALLS_PER_OVER } from '../domain/cricket.js';
import { BUCKETS, bucketForRuns, pointsFor, predictionWindow } from '../domain/predictions.js';
import { ApiError, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { key, redis } from '../lib/redis.js';

const view = (p) => ({
  id: p.id,
  matchId: p.matchId,
  innings: p.inningsNumber,
  over: p.over,
  bucket: p.bucket,
  status: p.status,
  createdAt: p.createdAt,
  actualRuns: p.score?.actualRuns ?? null,
  actualBucket: p.score?.actualBucket ?? null,
  points: p.score?.points ?? null,
});

export async function submitPrediction({ userId, matchId, innings, over, bucket }) {
  try {
    const created = await prisma.$transaction(async (tx) => {
      // Share lock: waits for a ball being stored, and holds back the next one.
      const [match] = await tx.$queryRaw`
        SELECT id, "oversPerInnings" FROM "Match" WHERE id = ${matchId} FOR SHARE`;
      if (!match) throw notFound('Match');

      const latest = await tx.innings.findFirst({ where: { matchId }, orderBy: { number: 'desc' } });
      const started = latest
        ? await tx.ball.aggregate({ where: { inningsId: latest.id }, _max: { over: true } })
        : null;
      const window = predictionWindow({
        innings,
        over,
        maxOvers: match.oversPerInnings,
        current: latest && {
          number: latest.number,
          isComplete: latest.status === 'COMPLETED',
          lastStartedOver: started._max.over ?? 0,
        },
      });
      if (window === 'INVALID') {
        throw new ApiError(400, 'INVALID_OVER', 'That over is not open for predictions.');
      }
      if (window === 'LOCKED') {
        throw new ApiError(409, 'PREDICTION_LOCKED', 'That over has already started. Predict the next one.');
      }
      return tx.prediction.create({ data: { userId, matchId, inningsNumber: innings, over, bucket } });
    });
    return view(created);
  } catch (error) {
    if (error.code === 'P2002') {
      throw new ApiError(409, 'DUPLICATE_PREDICTION', 'You have already predicted this over.');
    }
    throw error;
  }
}

export async function listPredictions({ userId, matchId, limit = 50 }) {
  const [rows, totals] = await Promise.all([
    prisma.prediction.findMany({
      where: { userId, matchId },
      orderBy: [{ inningsNumber: 'desc' }, { over: 'desc' }],
      take: limit,
      include: { score: true },
    }),
    prisma.predictionScore.aggregate({ where: { userId, matchId }, _sum: { points: true }, _count: true }),
  ]);
  const exact = await prisma.predictionScore.count({ where: { userId, matchId, points: pointsFor('0-5', '0-5') } });
  return {
    predictions: rows.map(view),
    summary: { points: totals._sum.points ?? 0, scored: totals._count, exact },
  };
}

/** Score every pending prediction for one finished over. Safe to run twice or in parallel. */
async function settleOver({ matchId, inningsNumber, over, runs }) {
  const actual = bucketForRuns(runs);
  const [a, b, c] = BUCKETS.map((bucket) => pointsFor(bucket, actual));
  return prisma.$transaction(async (tx) => {
    const scored = await tx.$queryRaw`
      INSERT INTO "PredictionScore" (id, "predictionId", "userId", "matchId", "actualRuns", "actualBucket", points)
      SELECT gen_random_uuid(), p.id, p."userId", p."matchId", ${runs}::int, ${actual},
             CASE p.bucket WHEN ${BUCKETS[0]} THEN ${a}::int WHEN ${BUCKETS[1]} THEN ${b}::int ELSE ${c}::int END
      FROM "Prediction" p
      WHERE p."matchId" = ${matchId} AND p."inningsNumber" = ${inningsNumber} AND p.over = ${over}
        AND p.status = 'PENDING'
      ON CONFLICT ("predictionId") DO NOTHING
      RETURNING "userId", points`;
    await tx.prediction.updateMany({
      where: { matchId, inningsNumber, over, status: 'PENDING' },
      data: { status: 'SCORED' },
    });
    return scored.map((s) => ({ ...s, innings: inningsNumber, over, actualRuns: runs, actualBucket: actual }));
  });
}

/**
 * Settle everything that can be settled. Looking for pending predictions
 * instead of trusting one "over finished" event means a crash between storing
 * the ball and scoring is repaired on the next call.
 */
export async function settlePredictions(matchId) {
  const groups = await prisma.prediction.groupBy({
    by: ['inningsNumber', 'over'],
    where: { matchId, status: 'PENDING' },
  });
  const results = [];
  for (const { inningsNumber, over } of groups) {
    const innings = await prisma.innings.findUnique({ where: { matchId_number: { matchId, number: inningsNumber } } });
    if (!innings) continue;
    const balls = await prisma.ball.findMany({
      where: { matchId, inningsNumber, over },
      select: { runs: true, extras: true, isLegal: true },
    });
    const legal = balls.filter((b) => b.isLegal).length;
    if (legal < BALLS_PER_OVER && innings.status !== 'COMPLETED') continue;
    if (balls.length === 0) {
      // The innings ended first, so this over was never bowled.
      await prisma.prediction.updateMany({
        where: { matchId, inningsNumber, over, status: 'PENDING' },
        data: { status: 'VOID' },
      });
      continue;
    }
    const runs = balls.reduce((sum, b) => sum + b.runs + b.extras, 0);
    results.push(...(await settleOver({ matchId, inningsNumber, over, runs })));
  }
  if (results.length > 0) await redis.del(boardKey(matchId)).catch(() => {});
  return results;
}

const boardKey = (matchId) => key('leaderboard', matchId);

const rankedQuery = (matchId) => prisma.$queryRaw`
  SELECT RANK() OVER (ORDER BY SUM(s.points) DESC)::int AS rank, s."userId", u.name,
         SUM(s.points)::int AS points, COUNT(*)::int AS predictions,
         COUNT(*) FILTER (WHERE s.points = 10)::int AS exact
  FROM "PredictionScore" s JOIN "User" u ON u.id = s."userId"
  WHERE s."matchId" = ${matchId}
  GROUP BY s."userId", u.name
  ORDER BY points DESC, exact DESC, u.name
  LIMIT 100`;

export async function getLeaderboard(matchId) {
  const cached = await redis.get(boardKey(matchId)).catch(() => null);
  if (cached) return JSON.parse(cached);
  const rows = await rankedQuery(matchId);
  await redis.set(boardKey(matchId), JSON.stringify(rows), 'EX', 5).catch(() => {});
  return rows;
}

/** A fan's own row, even when they are outside the visible top 100. */
export async function getStanding(matchId, userId) {
  const [row] = await prisma.$queryRaw`
    WITH totals AS (
      SELECT "userId", SUM(points)::int AS points, COUNT(*)::int AS predictions
      FROM "PredictionScore" WHERE "matchId" = ${matchId} GROUP BY "userId")
    SELECT (SELECT COUNT(*) + 1 FROM totals t WHERE t.points > me.points)::int AS rank, me.points, me.predictions
    FROM totals me WHERE me."userId" = ${userId}::uuid`;
  return row ?? null;
}
