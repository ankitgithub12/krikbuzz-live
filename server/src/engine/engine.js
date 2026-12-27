import { BALLS_PER_OVER } from '../domain/cricket.js';
import { MAX_BALL_INTERVAL_MS } from '../config.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { publish } from '../realtime/bus.js';
import { bowlBall, restartGame } from '../services/balls.js';
import { enqueueCommentary } from '../services/commentary.js';
import { alertOnBall, alertOnRanks } from '../services/push.js';
import { writeSummary } from '../services/summaries.js';
import { refreshSnapshot } from '../services/matches.js';
import { getLeaderboard, settlePredictions, settleQuestions } from '../services/predictions.js';

/**
 * Bowls the demo match and announces what happened.
 *
 * Every server can run an engine: the database decides who bowls each ball
 * (see bowlBall), so if one server dies another carries on without a gap.
 */
export function createEngine({ matchId, intervalMs, realtime }) {
  let timer = null;
  let stopped = true;
  let inFlight = Promise.resolve();
  let pace = intervalMs;

  /** The admin's chosen gap between balls, read back so that every server follows it. */
  async function interval() {
    const match = await prisma.match.findUnique({ where: { id: matchId }, select: { ballIntervalMs: true } });
    return Math.min(match?.ballIntervalMs ?? intervalMs, MAX_BALL_INTERVAL_MS);
  }
  const refreshPace = async () => {
    pace = await interval().catch(() => pace);
  };

  /** Runs only after the ball is committed. Nothing here can undo or delay it. */
  async function announce(event) {
    await realtime.deliverLocally(matchId, event);
    await publish(matchId, event);
    enqueueCommentary(event).catch((error) => logger.warn({ err: error.message }, 'commentary not queued'));
    const snapshot = await refreshSnapshot(matchId);
    await publish(matchId, { type: 'score', matchId, snapshot });
    // Not awaited: a slow push service must not slow the game.
    alertOnBall(matchId, event, snapshot).catch((error) => logger.warn({ err: error.message }, 'alerts not sent'));
    if (snapshot.innings.isComplete) {
      // Not awaited either: the model can take seconds.
      writeSummary(matchId, snapshot.innings.number).catch((error) => logger.warn({ err: error.message }, 'summary not written'));
    }
    if ((event.isLegal && event.ball === BALLS_PER_OVER) || snapshot.innings.isComplete) await settle();
  }

  async function settle() {
    const results = await settlePredictions(matchId);
    const answered = await settleQuestions(matchId);
    if (results.length === 0 && !answered) return;
    for (const { userId, ...result } of results) {
      realtime.notifyUser(userId, { type: 'prediction', matchId, ...result });
    }
    const leaderboard = (await getLeaderboard(matchId)).slice(0, 10);
    await publish(matchId, { type: 'leaderboard', matchId, leaderboard });
    alertOnRanks(matchId).catch((error) => logger.warn({ err: error.message }, 'rank alerts not sent'));
  }

  async function bowl(options = {}) {
    const event = await bowlBall({ matchId, ...options });
    if (event) {
      await announce(event).catch((error) => logger.error({ err: error, seq: event.seq }, 'announce failed'));
    }
    return event;
  }

  /** Fixed cadence: the time a ball takes to process is not added to the gap. */
  function schedule(dueAt) {
    if (stopped) return;
    timer = setTimeout(() => {
      inFlight = refreshPace()
        .then(() => bowl({ onlyIfRunning: true, minGapMs: pace * 0.8 }))
        .catch((error) => logger.error({ err: error }, 'engine tick failed'))
        .finally(() => schedule(Math.max(dueAt + pace, Date.now())));
    }, Math.max(0, dueAt - Date.now()));
  }

  return {
    bowl,
    interval,
    async start() {
      if (!stopped) return;
      stopped = false;
      await settle().catch((error) => logger.error({ err: error }, 'settling on start failed'));
      schedule(Date.now());
    },
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await inFlight;
    },
    async restart() {
      await restartGame(matchId);
      // The game just given up may have left answers to score.
      await settle();
    },
    /** Tell clients about a pause or resume. */
    async announceStatus() {
      const snapshot = await refreshSnapshot(matchId);
      await publish(matchId, { type: 'score', matchId, snapshot });
      return snapshot;
    },
  };
}
