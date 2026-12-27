import { BALLS_PER_OVER, describeResult, replayInnings, runRate } from '../domain/cricket.js';
import { nextPredictableOver } from '../domain/predictions.js';
import { winProbability } from '../domain/winProbability.js';
import { notFound } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { key, redis } from '../lib/redis.js';

/** Squads do not change while the server runs. */
const teamCache = new Map();
export async function getTeam(id) {
  if (!teamCache.has(id)) {
    const team = await prisma.team.findUniqueOrThrow({
      where: { id },
      include: { players: { orderBy: { battingOrder: 'asc' } } },
    });
    teamCache.set(id, team);
  }
  return teamCache.get(id);
}

const teamView = ({ id, name, shortName, color }) => ({ id, name, shortName, color });

export async function getMatchOrThrow(id) {
  const match = await prisma.match.findUnique({ where: { id } });
  if (!match) throw notFound('Match');
  return match;
}

/** Load the current game (one or two innings) and recalculate it from its balls. */
export async function loadGame(matchId, upTo) {
  const match = await getMatchOrThrow(matchId);
  const latest = await prisma.innings.findFirst({
    where: { matchId, ...(upTo && { number: upTo }) },
    orderBy: { number: 'desc' },
  });
  const rows = latest
    ? await prisma.innings.findMany({
        where: { matchId, number: { gte: latest.number % 2 === 1 ? latest.number : latest.number - 1, lte: latest.number } },
        orderBy: { number: 'asc' },
        include: { balls: { orderBy: { seq: 'asc' } } },
      })
    : [];
  const innings = await Promise.all(
    rows.map(async (row) => {
      const [batting, bowling] = await Promise.all([getTeam(row.battingTeamId), getTeam(row.bowlingTeamId)]);
      return {
        number: row.number,
        batting,
        bowling,
        lastSeq: row.balls.at(-1)?.seq ?? 0,
        board: replayInnings({
          balls: row.balls,
          batting: batting.players,
          bowling: bowling.players,
          maxOvers: match.oversPerInnings,
          target: row.target,
        }),
      };
    }),
  );
  const [first, second] = innings;
  const result = second
    ? describeResult({
        first: first.board,
        second: second.board,
        firstTeam: first.batting.name,
        secondTeam: second.batting.name,
      })
    : null;
  return { match, innings, result };
}

/** How the game before this one finished, or null for the first game. */
async function previousGame(match, game) {
  if (game < 1) return null;
  const rows = await prisma.innings.findMany({
    where: { matchId: match.id, number: { in: [game * 2 - 1, game * 2] } },
    orderBy: { number: 'asc' },
    include: { balls: { orderBy: { seq: 'asc' } } },
  });
  if (rows.length < 2) return null;
  const [first, second] = await Promise.all(
    rows.map(async (row) => {
      const [batting, bowling] = await Promise.all([getTeam(row.battingTeamId), getTeam(row.bowlingTeamId)]);
      const board = replayInnings({
        balls: row.balls,
        batting: batting.players,
        bowling: bowling.players,
        maxOvers: match.oversPerInnings,
        target: row.target,
      });
      return { batting, board };
    }),
  );
  const result = describeResult({
    first: first.board,
    second: second.board,
    firstTeam: first.batting.name,
    secondTeam: second.batting.name,
  });
  // Only a game given up part way has no result once a later one exists.
  return { game, result: result ?? 'No result: the match was restarted', runs: second.board.runs, wickets: second.board.wickets };
}

const inningsSummary = ({ number, batting, bowling, board }, maxOvers) => {
  const ballsLeft = maxOvers * BALLS_PER_OVER - board.legalBalls;
  const runsNeeded = board.target === null ? null : Math.max(0, board.target - board.runs);
  return {
    number,
    ordinal: number % 2 === 1 ? 1 : 2,
    battingTeam: teamView(batting),
    bowlingTeam: teamView(bowling),
    runs: board.runs,
    wickets: board.wickets,
    overs: board.overs,
    legalBalls: board.legalBalls,
    runRate: board.runRate,
    extras: board.extras,
    target: board.target,
    runsNeeded,
    ballsLeft,
    fours: board.batters.reduce((sum, b) => sum + b.fours, 0),
    sixes: board.batters.reduce((sum, b) => sum + b.sixes, 0),
    projected: board.isComplete ? board.runs : Math.round(board.runs + (board.runRate * ballsLeft) / BALLS_PER_OVER),
    requiredRate: runsNeeded === null || ballsLeft === 0 ? null : runRate(runsNeeded, ballsLeft),
    isComplete: board.isComplete,
  };
};

/** Everything the live score header needs. `lastSeq` says which ball it includes. */
export async function buildSnapshot(matchId) {
  const { match, innings, result } = await loadGame(matchId);
  const [home, away] = await Promise.all([getTeam(match.homeTeamId), getTeam(match.awayTeamId)]);
  const base = {
    id: match.id,
    title: match.title,
    venue: match.venue,
    status: match.simulatorStatus === 'RUNNING' ? 'LIVE' : 'PAUSED',
    oversPerInnings: match.oversPerInnings,
    teams: [teamView(home), teamView(away)],
    lastSeq: 0,
    game: 1,
    innings: null,
    previousInnings: null,
    striker: null,
    nonStriker: null,
    bowler: null,
    partnership: null,
    freeHit: false,
    recentBalls: [],
    currentOver: null,
    nextOver: { innings: 1, over: 1 },
    result,
    previousGame: null,
    winProbability: 50,
  };
  if (innings.length === 0) return base;

  const current = innings.at(-1);
  const { board } = current;
  const batter = (id) => (board.isComplete ? null : (board.batters.find((b) => b.playerId === id) ?? null));
  return {
    ...base,
    // A game that has just been restarted has no balls of its own yet.
    lastSeq: current.lastSeq || match.lastSeq,
    game: Math.ceil(current.number / 2),
    innings: inningsSummary(current, match.oversPerInnings),
    previousInnings: innings.length === 2 ? inningsSummary(innings[0], match.oversPerInnings) : null,
    striker: batter(board.strikerId),
    nonStriker: batter(board.nonStrikerId),
    bowler: board.bowlers.find((b) => b.playerId === board.lastBowlerId) ?? null,
    partnership: board.partnership,
    freeHit: board.freeHit,
    recentBalls: board.overSummaries.slice(-4).flatMap((o) => o.balls),
    previousGame: await previousGame(match, Math.ceil(current.number / 2) - 1),
    winProbability: winProbability(board, match.oversPerInnings),
    currentOver: board.overSummaries.at(-1),
    nextOver: nextPredictableOver({
      number: current.number,
      isComplete: board.isComplete,
      lastStartedOver: board.lastStartedOver,
      maxOvers: match.oversPerInnings,
    }),
  };
}

const snapshotKey = (matchId) => key('snapshot', matchId);

/** Rebuild after a ball or a status change. Only writers call this, so the cache never goes backwards for long. */
export async function refreshSnapshot(matchId) {
  const snapshot = await buildSnapshot(matchId);
  await redis
    .set(snapshotKey(matchId), JSON.stringify(snapshot), 'EX', 15)
    .catch((error) => logger.warn({ err: error.message }, 'snapshot cache write failed'));
  return snapshot;
}

export async function getSnapshot(matchId) {
  const cached = await redis.get(snapshotKey(matchId)).catch(() => null);
  return cached ? JSON.parse(cached) : buildSnapshot(matchId);
}

export async function listMatches() {
  const matches = await prisma.match.findMany({ select: { id: true }, orderBy: { createdAt: 'asc' } });
  return Promise.all(matches.map((m) => getSnapshot(m.id)));
}

/** Each over with the total and run rate at its end, so the browser never adds up runs. */
function withRunRate(overs) {
  let total = 0;
  let legalBalls = 0;
  return overs.map(({ over, runs, wickets, bowler, end, balls }) => {
    total += runs;
    legalBalls += balls.filter((b) => b.isLegal).length;
    return { over, runs, wickets, bowler, end, total, runRate: runRate(total, legalBalls) };
  });
}

export async function getScorecard(matchId) {
  const { match, innings, result } = await loadGame(matchId);
  return {
    result,
    innings: innings.map((entry) => ({
      ...inningsSummary(entry, match.oversPerInnings),
      batters: entry.board.batters,
      bowlers: entry.board.bowlers,
      fallOfWickets: entry.board.fallOfWickets,
      partnership: entry.board.partnership,
      overs: entry.board.overs,
      overSummaries: withRunRate(entry.board.overSummaries),
    })),
  };
}
