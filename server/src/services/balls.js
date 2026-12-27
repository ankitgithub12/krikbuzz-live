import { replayInnings, isLegalDelivery } from '../domain/cricket.js';
import { nextDelivery } from '../domain/simulator.js';
import { notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { getTeam } from './matches.js';

const ref = (id, name) => (id ? { id, name } : null);

/** The one public shape of a delivery, used by REST, WebSocket and replay alike. */
export function toBallEvent(ball) {
  return {
    type: 'ball',
    seq: ball.seq,
    matchId: ball.matchId,
    innings: ball.inningsNumber,
    over: ball.over,
    ball: ball.ball,
    overs: `${ball.over - 1}.${ball.ball}`,
    runs: ball.runs,
    extras: ball.extras,
    totalRuns: ball.runs + ball.extras,
    extraType: ball.extraType,
    isLegal: isLegalDelivery(ball.extraType),
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    striker: ref(ball.strikerId, ball.striker.name),
    nonStriker: ref(ball.nonStrikerId, ball.nonStriker.name),
    bowler: ref(ball.bowlerId, ball.bowler.name),
    dismissedPlayer: ref(ball.dismissedPlayerId, ball.dismissedPlayer?.name),
    fielder: ref(ball.fielderId, ball.fielder?.name),
    commentary: ball.commentary ? { text: ball.commentary.text, source: ball.commentary.source } : null,
    timestamp: ball.createdAt.toISOString(),
  };
}

const name = { select: { name: true } };
export const ballInclude = {
  striker: name,
  nonStriker: name,
  bowler: name,
  dismissedPlayer: name,
  fielder: name,
  commentary: { select: { text: true, source: true } },
};

/** Stored events with since < seq <= upTo, oldest first. */
export async function fetchBallEvents(matchId, since, upTo, limit) {
  const rows = await prisma.ball.findMany({
    where: { matchId, seq: { gt: since, ...(upTo !== undefined && { lte: upTo }) } },
    orderBy: { seq: 'asc' },
    take: limit,
    include: ballInclude,
  });
  return rows.map(toBallEvent);
}

/** Most recent events, oldest first. */
export async function fetchRecentBallEvents(matchId, limit) {
  const rows = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'desc' },
    take: limit,
    include: ballInclude,
  });
  return rows.reverse().map(toBallEvent);
}

/**
 * Give up the game being played and set up the next one from ball one. Nothing
 * is deleted. Pressing it again before a ball is bowled changes nothing.
 */
export async function restartGame(matchId) {
  await prisma.$transaction(async (tx) => {
    const [match] = await tx.$queryRaw`
      SELECT id, "homeTeamId", "awayTeamId" FROM "Match" WHERE id = ${matchId} FOR UPDATE`;
    if (!match) throw notFound('Match');
    await tx.match.update({ where: { id: matchId }, data: { simulatorStatus: 'RUNNING' } });

    const latest = await tx.innings.findFirst({
      where: { matchId },
      orderBy: { number: 'desc' },
      include: { _count: { select: { balls: true } } },
    });
    if (!latest || latest._count.balls === 0) return;
    if (latest.status === 'LIVE') {
      await tx.innings.update({ where: { id: latest.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
    }
    // Given up during the first innings, so the chase is skipped and its number with it.
    const skipped = latest.number % 2 === 1 ? latest.number + 1 : null;
    if (skipped) {
      const where = { matchId, inningsNumber: skipped, status: 'PENDING' };
      await tx.pick.updateMany({ where, data: { status: 'VOID' } });
      await tx.prediction.updateMany({ where, data: { status: 'VOID' } });
    }
    await openNextInnings(tx, match, { number: skipped ?? latest.number }, 0);
  });
}

export async function latestSeq(matchId) {
  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { lastSeq: true } });
  return match?.lastSeq ?? 0;
}

async function openNextInnings(tx, match, previous, previousRuns) {
  const number = (previous?.number ?? 0) + 1;
  const isChase = number % 2 === 0;
  // Teams take turns to bat first from one game to the next.
  const homeFirst = Math.ceil(number / 2) % 2 === 1;
  const homeBats = homeFirst !== isChase;
  return tx.innings.create({
    data: {
      matchId: match.id,
      number,
      battingTeamId: homeBats ? match.homeTeamId : match.awayTeamId,
      bowlingTeamId: homeBats ? match.awayTeamId : match.homeTeamId,
      target: isChase ? previousRuns + 1 : null,
    },
  });
}

/**
 * Bowl and store one delivery.
 *
 * The match row lock makes this safe with several server processes: sequence
 * numbers are gapless and commit in order, and predictions (which take a share
 * lock on the same row) can never slip in after an over has started.
 *
 * @param {object} options
 * @param {number} [options.minGapMs] skip if the last ball is more recent than this.
 *   This is how several servers can all run the engine without bowling twice.
 * @param {boolean} [options.onlyIfRunning] skip while the simulator is paused
 * @returns {Promise<object|null>} the stored ball event, or null when skipped
 */
export async function bowlBall({ matchId, outcome, rng, minGapMs = 0, onlyIfRunning = false }) {
  return prisma.$transaction(async (tx) => {
    const [match] = await tx.$queryRaw`
      SELECT id, "homeTeamId", "awayTeamId", "oversPerInnings", "simulatorStatus"::text AS "simulatorStatus",
             "lastSeq", clock_timestamp() AS now
      FROM "Match" WHERE id = ${matchId} FOR UPDATE`;
    if (!match) throw notFound('Match');
    if (onlyIfRunning && match.simulatorStatus !== 'RUNNING') return null;

    let innings = await tx.innings.findFirst({
      where: { matchId },
      orderBy: { number: 'desc' },
      include: { balls: { orderBy: { seq: 'asc' } } },
    });
    // clock_timestamp() may have been read before the lock was granted, so compare with the last ball.
    const lastBall = innings?.balls.at(-1);
    if (minGapMs && lastBall && match.now - lastBall.createdAt < minGapMs) return null;

    if (!innings || innings.status === 'COMPLETED') {
      const previousRuns = innings?.balls.reduce((sum, b) => sum + b.runs + b.extras, 0) ?? 0;
      innings = { ...(await openNextInnings(tx, match, innings, previousRuns)), balls: [] };
    }

    const [batting, bowling] = await Promise.all([getTeam(innings.battingTeamId), getTeam(innings.bowlingTeamId)]);
    const rules = {
      batting: batting.players,
      bowling: bowling.players,
      maxOvers: match.oversPerInnings,
      target: innings.target,
    };
    const delivery = nextDelivery({
      state: replayInnings({ balls: innings.balls, ...rules }),
      bowling: bowling.players,
      maxOvers: match.oversPerInnings,
      outcome,
      rng,
    });

    const seq = match.lastSeq + 1;
    const ball = await tx.ball.create({
      data: {
        ...delivery,
        matchId,
        seq,
        inningsId: innings.id,
        inningsNumber: innings.number,
        createdAt: match.now,
      },
      include: ballInclude,
    });
    await tx.match.update({ where: { id: matchId }, data: { lastSeq: seq } });

    if (replayInnings({ balls: [...innings.balls, ball], ...rules }).isComplete) {
      await tx.innings.update({
        where: { id: innings.id },
        data: { status: 'COMPLETED', completedAt: ball.createdAt },
      });
    }
    return toBallEvent(ball);
  });
}
