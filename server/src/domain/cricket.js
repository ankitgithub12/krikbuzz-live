/**
 * Pure cricket rules. Everything shown as a score anywhere in the product is
 * produced by `replayInnings` from stored deliveries; nothing else adds runs.
 */
export const BALLS_PER_OVER = 6;

const ILLEGAL = new Set(['WIDE', 'NO_BALL']);
/** A run out is never credited to the bowler. */
const BOWLER_WICKETS = new Set(['BOWLED', 'CAUGHT', 'LBW', 'STUMPED']);

export const isLegalDelivery = (extraType) => !ILLEGAL.has(extraType);

/** 27 legal balls -> "4.3" (four overs and three balls, not 4.5). */
export const formatOvers = (legalBalls) =>
  `${Math.floor(legalBalls / BALLS_PER_OVER)}.${legalBalls % BALLS_PER_OVER}`;

const round2 = (value) => Math.round(value * 100) / 100;

export const runRate = (runs, legalBalls) =>
  legalBalls === 0 ? 0 : round2((runs * BALLS_PER_OVER) / legalBalls);

/** Runs the batters physically ran, which decides who is on strike next. */
export function runsRun({ runs, extras, extraType }) {
  if (extraType === 'WIDE') return extras - 1;
  if (extraType === 'BYE' || extraType === 'LEG_BYE') return extras;
  return runs === 4 || runs === 6 ? 0 : runs;
}

const newBatter = (player) => ({
  playerId: player.id,
  name: player.name,
  runs: 0,
  balls: 0,
  fours: 0,
  sixes: 0,
  isOut: false,
  dismissal: null,
});

const newBowler = (playerId, name) => ({
  playerId,
  name,
  runs: 0,
  legalBalls: 0,
  wickets: 0,
  maidens: 0,
  wides: 0,
  noBalls: 0,
});

function describeDismissal(ball, nameOf) {
  const bowler = nameOf(ball.bowlerId);
  const fielder = ball.fielderId ? nameOf(ball.fielderId) : null;
  switch (ball.wicketType) {
    case 'BOWLED':
      return `b ${bowler}`;
    case 'LBW':
      return `lbw b ${bowler}`;
    case 'CAUGHT':
      return fielder && fielder !== bowler ? `c ${fielder} b ${bowler}` : `c & b ${bowler}`;
    case 'STUMPED':
      return `st ${fielder ?? 'keeper'} b ${bowler}`;
    default:
      return fielder ? `run out (${fielder})` : 'run out';
  }
}

/**
 * Rebuild an innings from its deliveries (ordered by seq).
 *
 * @param {object} input
 * @param {object[]} input.balls stored deliveries
 * @param {{id: string, name: string}[]} input.batting batting side in batting order
 * @param {{id: string, name: string}[]} input.bowling bowling side
 * @param {number} input.maxOvers
 * @param {number|null} [input.target] runs needed to win, second innings only
 */
export function replayInnings({ balls, batting, bowling, maxOvers, target = null }) {
  const names = new Map([...batting, ...bowling].map((p) => [p.id, p.name]));
  const nameOf = (id) => names.get(id) ?? 'Unknown player';
  const batters = new Map(batting.slice(0, 2).map((p) => [p.id, newBatter(p)]));
  const bowlers = new Map();
  const overs = [];
  const fallOfWickets = [];
  const extras = { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 };

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let strikerId = batting[0].id;
  let nonStrikerId = batting[1].id;
  let bowlerId = null;
  let freeHit = false;
  let partnership = { runs: 0, balls: 0 };
  let overConceded = 0;

  for (const ball of balls) {
    strikerId = ball.strikerId;
    nonStrikerId = ball.nonStrikerId;
    bowlerId = ball.bowlerId;

    const legal = isLegalDelivery(ball.extraType);
    const total = ball.runs + ball.extras;
    const striker = batters.get(strikerId);
    if (!bowlers.has(bowlerId)) bowlers.set(bowlerId, newBowler(bowlerId, nameOf(bowlerId)));
    const bowler = bowlers.get(bowlerId);

    if (overs.at(-1)?.over !== ball.over) {
      overs.push({ over: ball.over, runs: 0, wickets: 0, bowler: nameOf(bowlerId), balls: [] });
      overConceded = 0;
    }
    const over = overs.at(-1);

    runs += total;
    over.runs += total;
    partnership.runs += total;

    striker.runs += ball.runs;
    if (ball.runs === 4) striker.fours += 1;
    if (ball.runs === 6) striker.sixes += 1;
    // A no-ball counts as faced, a wide does not.
    if (ball.extraType !== 'WIDE') {
      striker.balls += 1;
      partnership.balls += 1;
    }

    const conceded =
      ball.runs + (ball.extraType === 'WIDE' || ball.extraType === 'NO_BALL' ? ball.extras : 0);
    bowler.runs += conceded;
    overConceded += conceded;

    if (ball.extraType === 'WIDE') extras.wides += ball.extras;
    if (ball.extraType === 'NO_BALL') extras.noBalls += ball.extras;
    if (ball.extraType === 'BYE') extras.byes += ball.extras;
    if (ball.extraType === 'LEG_BYE') extras.legByes += ball.extras;
    if (ball.extraType === 'WIDE') bowler.wides += 1;
    if (ball.extraType === 'NO_BALL') bowler.noBalls += 1;
    extras.total += ball.extras;

    if (legal) {
      legalBalls += 1;
      bowler.legalBalls += 1;
    }

    // A free hit survives a wide or another no-ball; a legal ball uses it up.
    freeHit = ball.extraType === 'NO_BALL' || (freeHit && !legal);

    if (runsRun(ball) % 2 === 1) [strikerId, nonStrikerId] = [nonStrikerId, strikerId];

    if (ball.isWicket) {
      wickets += 1;
      over.wickets += 1;
      if (BOWLER_WICKETS.has(ball.wicketType)) bowler.wickets += 1;
      const out = batters.get(ball.dismissedPlayerId);
      out.isOut = true;
      out.dismissal = describeDismissal(ball, nameOf);
      fallOfWickets.push({
        wicket: wickets,
        runs,
        overs: formatOvers(legalBalls),
        playerId: out.playerId,
        name: out.name,
      });
      partnership = { runs: 0, balls: 0 };

      const incoming = batting[wickets + 1] ?? null;
      if (incoming) batters.set(incoming.id, newBatter(incoming));
      if (strikerId === out.playerId) strikerId = incoming?.id ?? null;
      else nonStrikerId = incoming?.id ?? null;
    }

    over.balls.push(ballSummary(ball));
    // The score as it stood after this over's latest ball.
    over.end = {
      runs,
      wickets,
      batters: [strikerId, nonStrikerId]
        .map((id) => batters.get(id))
        .filter(Boolean)
        .map(({ name, runs: scored, balls: faced }) => ({ name, runs: scored, balls: faced })),
    };

    if (legal && legalBalls % BALLS_PER_OVER === 0) {
      if (overConceded === 0) bowler.maidens += 1;
      [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
    }
  }

  const allOut = wickets >= batting.length - 1;
  const oversDone = legalBalls >= maxOvers * BALLS_PER_OVER;
  const targetReached = target !== null && runs >= target;
  const overInProgress = overs.length > 0 && !isOverComplete(balls, legalBalls);

  return {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: runRate(runs, legalBalls),
    extras,
    target,
    isComplete: allOut || oversDone || targetReached,
    completedBy: targetReached ? 'TARGET' : allOut ? 'ALL_OUT' : oversDone ? 'OVERS' : null,
    freeHit,
    strikerId,
    nonStrikerId,
    /** Bowler of the over in progress; null between overs. */
    currentBowlerId: overInProgress ? bowlerId : null,
    lastBowlerId: bowlerId,
    /** Highest over that has had at least one delivery (0 before the first). */
    lastStartedOver: overs.at(-1)?.over ?? 0,
    partnership,
    fallOfWickets,
    batters: [...batters.values()].map((b) => ({
      ...b,
      strikeRate: b.balls === 0 ? 0 : round2((b.runs * 100) / b.balls),
    })),
    bowlers: [...bowlers.values()].map((b) => ({
      ...b,
      overs: formatOvers(b.legalBalls),
      economy: runRate(b.runs, b.legalBalls),
    })),
    overSummaries: overs,
  };
}

const isOverComplete = (balls, legalBalls) =>
  legalBalls > 0 && legalBalls % BALLS_PER_OVER === 0 && isLegalDelivery(balls.at(-1).extraType);

export function ballSummary(ball) {
  return {
    seq: ball.seq,
    over: ball.over,
    ball: ball.ball,
    runs: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType ?? null,
    isWicket: ball.isWicket,
    isLegal: isLegalDelivery(ball.extraType),
  };
}

/** Result of a finished chase, or null while the game is still on. */
export function describeResult({ first, second, firstTeam, secondTeam, playersPerSide = 11 }) {
  if (!first?.isComplete || !second?.isComplete) return null;
  if (second.runs > first.runs) {
    const left = playersPerSide - 1 - second.wickets;
    return `${secondTeam} won by ${left} ${left === 1 ? 'wicket' : 'wickets'}`;
  }
  if (second.runs === first.runs) return 'Match tied';
  const margin = first.runs - second.runs;
  return `${firstTeam} won by ${margin} ${margin === 1 ? 'run' : 'runs'}`;
}
