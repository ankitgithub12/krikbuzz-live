import { BALLS_PER_OVER } from '../domain/cricket.js';
import { ApiError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { buildSnapshot, getSnapshot } from './matches.js';

/** Questions about a match besides "how many runs in this over". Polls are worth no points. */
export const PICK_POINTS = { POWERPLAY: 15, BOUNDARY: 10, WINNER: 0, BATTER: 0 };
export const PICK_KINDS = Object.keys(PICK_POINTS);

const POWERPLAY_OVERS = 6;
/** The powerplay question closes when this over starts. */
const POWERPLAY_LOCK_OVER = 3;

const POWERPLAY_CHOICES = [
  { value: '<45', label: 'Under 45' },
  { value: '45-55', label: '45 to 55' },
  { value: '56+', label: '56 or more' },
];
const BOUNDARY_CHOICES = [
  { value: 'FOUR', label: 'Four' },
  { value: 'SIX', label: 'Six' },
  { value: 'NONE', label: 'None' },
];

const powerplayBand = (runs) => (runs < 45 ? '<45' : runs <= 55 ? '45-55' : '56+');

/** The questions that can be answered right now. */
function openQuestions(snapshot) {
  const { innings, nextOver, teams, currentOver } = snapshot;
  const number = innings?.number ?? 1;
  const started = currentOver?.over ?? 0;
  const ppOpen = !innings || (!innings.isComplete && started < POWERPLAY_LOCK_OVER);
  const ppInnings = ppOpen ? number : number + 1;

  // A game is two innings. The winner can be picked until the second one starts.
  const secondUnderWay = number % 2 === 0;
  const game = secondUnderWay && innings.isComplete ? number / 2 + 1 : Math.ceil(number / 2);

  const questions = [
    { kind: 'POWERPLAY', innings: ppInnings, ref: 0, open: true, choices: POWERPLAY_CHOICES },
    { kind: 'BOUNDARY', innings: nextOver.innings, ref: nextOver.over, open: true, choices: BOUNDARY_CHOICES },
    {
      kind: 'WINNER',
      innings: game * 2 - 1,
      ref: game,
      open: !secondUnderWay || innings.isComplete,
      choices: teams.map((team) => ({ value: team.id, label: team.name })),
    },
  ];
  const batters = [snapshot.striker, snapshot.nonStriker].filter(Boolean);
  if (innings && !innings.isComplete && batters.length === 2) {
    questions.push({
      kind: 'BATTER',
      innings: number,
      // Asking again after every boundary gives each answer a new poll.
      ref: innings.fours + innings.sixes,
      open: true,
      choices: batters.map((b) => ({ value: b.playerId, label: b.name })),
    });
  }
  return questions.map((q) => ({ ...q, points: PICK_POINTS[q.kind] }));
}

const sameQuestion = (a, b) => a.kind === b.kind && a.inningsNumber === b.innings && a.ref === b.ref;

/** Open questions with the crowd's votes, plus this fan's own answer. */
export async function getQuestions(matchId, userId) {
  const questions = openQuestions(await getSnapshot(matchId));
  const where = { matchId, OR: questions.map((q) => ({ kind: q.kind, inningsNumber: q.innings, ref: q.ref })) };
  const [votes, mine] = await Promise.all([
    prisma.pick.groupBy({ by: ['kind', 'inningsNumber', 'ref', 'choice'], where, _count: true }),
    userId ? prisma.pick.findMany({ where: { ...where, userId } }) : [],
  ]);
  return questions.map((q) => {
    const rows = votes.filter((v) => sameQuestion(v, q));
    const counts = Object.fromEntries(q.choices.map((c) => [c.value, rows.find((r) => r.choice === c.value)?._count ?? 0]));
    return {
      ...q,
      votes: counts,
      total: rows.reduce((sum, r) => sum + r._count, 0),
      mine: mine.find((m) => sameQuestion(m, q))?.choice ?? null,
    };
  });
}

/**
 * The scoreboard is read before the transaction: reading it from inside would
 * need a second database connection while holding one, and a crowd answering at
 * once would use up the pool. The lock then proves no ball has been stored since.
 */
export async function submitPick({ userId, matchId, kind, innings, ref, choice }) {
  const closed = () => new ApiError(409, 'PICK_LOCKED', 'That question has closed. Try the next one.');
  let snapshot = await getSnapshot(matchId);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const question = openQuestions(snapshot).find((q) => q.kind === kind);
    if (!question?.open || question.innings !== innings || question.ref !== ref) throw closed();
    if (!question.choices.some((c) => c.value === choice)) {
      throw new ApiError(400, 'INVALID_CHOICE', 'That is not one of the choices.');
    }
    try {
      const saved = await prisma.$transaction(async (tx) => {
        // Share lock: no ball can be stored while the answer is saved.
        const [match] = await tx.$queryRaw`SELECT "lastSeq" FROM "Match" WHERE id = ${matchId} FOR SHARE`;
        if (match.lastSeq !== snapshot.lastSeq) return false;
        await tx.pick.create({ data: { userId, matchId, inningsNumber: innings, kind, ref, choice } });
        return true;
      });
      if (saved) return;
    } catch (error) {
      if (error.code === 'P2002') throw new ApiError(409, 'DUPLICATE_PICK', 'You have already answered this one.');
      throw error;
    }
    snapshot = await buildSnapshot(matchId);
  }
  throw closed();
}

const bowled = (matchId, inningsNumber, overs) =>
  prisma.ball.findMany({
    where: { matchId, inningsNumber, over: overs },
    orderBy: { seq: 'asc' },
    select: { runs: true, extras: true, isLegal: true },
  });

/** The winning choice, "VOID" if it was never bowled, or null if it is too early to say. */
async function answerFor(matchId, { kind, inningsNumber, ref }) {
  const innings = await prisma.innings.findUnique({ where: { matchId_number: { matchId, number: inningsNumber } } });
  if (!innings) return null;
  const over = innings.status === 'COMPLETED';

  if (kind === 'BOUNDARY') {
    const balls = await bowled(matchId, inningsNumber, ref);
    const first = balls.find((b) => b.runs === 4 || b.runs === 6);
    if (first) return first.runs === 4 ? 'FOUR' : 'SIX';
    if (balls.filter((b) => b.isLegal).length >= BALLS_PER_OVER) return 'NONE';
    return over ? (balls.length ? 'NONE' : 'VOID') : null;
  }

  const balls = await bowled(matchId, inningsNumber, { lte: POWERPLAY_OVERS });
  const complete = balls.filter((b) => b.isLegal).length >= POWERPLAY_OVERS * BALLS_PER_OVER;
  if (!complete && !over) return null;
  return balls.length ? powerplayBand(balls.reduce((sum, b) => sum + b.runs + b.extras, 0)) : 'VOID';
}

/** Score every pick that can now be answered. Safe to run twice. Returns how many were scored. */
export async function settlePicks(matchId) {
  const groups = await prisma.pick.groupBy({
    by: ['kind', 'inningsNumber', 'ref'],
    where: { matchId, status: 'PENDING', kind: { in: ['POWERPLAY', 'BOUNDARY'] } },
  });
  let settled = 0;
  for (const group of groups) {
    const answer = await answerFor(matchId, group);
    if (answer === null) continue;
    const where = { matchId, ...group, status: 'PENDING' };
    if (answer === 'VOID') {
      await prisma.pick.updateMany({ where, data: { status: 'VOID' } });
      continue;
    }
    const [hit, miss] = await prisma.$transaction([
      prisma.pick.updateMany({ where: { ...where, choice: answer }, data: { status: 'SCORED', points: PICK_POINTS[group.kind] } }),
      prisma.pick.updateMany({ where: { ...where, choice: { not: answer } }, data: { status: 'SCORED' } }),
    ]);
    settled += hit.count + miss.count;
  }
  return settled;
}
