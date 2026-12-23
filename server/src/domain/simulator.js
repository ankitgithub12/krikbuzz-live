import { BALLS_PER_OVER, isLegalDelivery } from './cricket.js';

/** Relative likelihood of each outcome, tuned for a lively T20. */
export const OUTCOME_WEIGHTS = {
  DOT: 30,
  ONE: 33,
  TWO: 8,
  THREE: 1,
  FOUR: 11,
  SIX: 5,
  WICKET: 5,
  WIDE: 3.5,
  NO_BALL: 1,
  BYE: 1,
  LEG_BYE: 1.5,
};
export const OUTCOMES = Object.keys(OUTCOME_WEIGHTS);

const BAT_RUNS = { DOT: 0, ONE: 1, TWO: 2, THREE: 3, FOUR: 4, SIX: 6 };

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

export function pickWeighted(weights, rng) {
  const entries = Object.entries(weights);
  let roll = rng() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [key, weight] of entries) {
    roll -= weight;
    if (roll < 0) return key;
  }
  return entries.at(-1)[0];
}

/**
 * Choose who bowls the next over. Nobody bowls two in a row or exceeds the
 * quota; staying near the top of the remaining quota avoids a dead end where
 * only the previous bowler has overs left.
 */
export function chooseBowler({ state, bowling, maxOvers, rng }) {
  const quota = Math.ceil(maxOvers / 5);
  const used = new Map(state.bowlers.map((b) => [b.playerId, Math.ceil(b.legalBalls / BALLS_PER_OVER)]));
  const eligible = bowling
    .filter((p) => p.canBowl && p.id !== state.lastBowlerId)
    .map((p) => ({ id: p.id, left: quota - (used.get(p.id) ?? 0) }))
    .filter((p) => p.left > 0);
  if (eligible.length === 0) throw new Error('No eligible bowler for the next over');
  const most = Math.max(...eligible.map((p) => p.left));
  return pick(eligible.filter((p) => p.left >= most - 1), rng).id;
}

function wicketFields({ state, bowling, bowlerId, rng }) {
  // On a free hit the only way out is a run out.
  const wicketType = state.freeHit
    ? 'RUN_OUT'
    : pickWeighted({ CAUGHT: 55, BOWLED: 22, LBW: 12, RUN_OUT: 7, STUMPED: 4 }, rng);
  const keeper = bowling.find((p) => p.isKeeper) ?? bowling[0];
  const others = bowling.filter((p) => p.id !== bowlerId);
  return {
    isWicket: true,
    wicketType,
    dismissedPlayerId:
      wicketType === 'RUN_OUT' && rng() < 0.5 ? state.nonStrikerId : state.strikerId,
    fielderId:
      wicketType === 'CAUGHT' || wicketType === 'RUN_OUT'
        ? pick(others, rng).id
        : wicketType === 'STUMPED'
          ? keeper.id
          : null,
  };
}

/**
 * Produce the next delivery for an innings. It does not know about sequence
 * numbers or storage: the ball service assigns those inside its transaction.
 */
export function nextDelivery({ state, bowling, maxOvers, rng = Math.random, outcome }) {
  if (state.isComplete) throw new Error('Innings is already complete');
  // A requested outcome is bowled in its plainest form: a wide is one run.
  const varied = outcome === undefined;
  const kind = outcome ?? pickWeighted(OUTCOME_WEIGHTS, rng);
  const bowlerId = state.currentBowlerId ?? chooseBowler({ state, bowling, maxOvers, rng });

  const delivery = {
    over: Math.floor(state.legalBalls / BALLS_PER_OVER) + 1,
    ball: (state.legalBalls % BALLS_PER_OVER) + 1,
    runs: BAT_RUNS[kind] ?? 0,
    extras: 0,
    extraType: null,
    isWicket: false,
    wicketType: null,
    dismissedPlayerId: null,
    fielderId: null,
    strikerId: state.strikerId,
    nonStrikerId: state.nonStrikerId,
    bowlerId,
  };

  if (kind === 'WIDE') {
    delivery.extraType = 'WIDE';
    delivery.extras = varied && rng() < 0.08 ? 5 : 1;
  } else if (kind === 'NO_BALL') {
    delivery.extraType = 'NO_BALL';
    delivery.extras = 1;
    delivery.runs = !varied ? 0 : Number(pickWeighted({ 0: 50, 1: 25, 4: 15, 6: 10 }, rng));
  } else if (kind === 'BYE' || kind === 'LEG_BYE') {
    delivery.extraType = kind;
    delivery.extras = !varied ? 1 : Number(pickWeighted({ 1: 75, 2: 12, 4: 13 }, rng));
  } else if (kind === 'WICKET') {
    Object.assign(delivery, wicketFields({ state, bowling, bowlerId, rng }));
  }

  delivery.isLegal = isLegalDelivery(delivery.extraType);
  return delivery;
}
