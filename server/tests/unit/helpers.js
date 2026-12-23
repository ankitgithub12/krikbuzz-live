import { replayInnings } from '../../src/domain/cricket.js';
import { TEAMS } from '../../src/data/demo.js';

export const [batting, bowling] = TEAMS.map((t) => t.players);

/** Small deterministic generator (mulberry32) so failures can be reproduced. */
export function seededRng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const board = (balls, options = {}) =>
  replayInnings({ balls, batting, bowling, maxOvers: 20, ...options });

/** Build a valid sequence of deliveries, filling in whoever is on strike. */
export function innings(deliveries, options = {}) {
  const balls = [];
  for (const delivery of deliveries) {
    const state = board(balls, options);
    const over = Math.floor(state.legalBalls / 6) + 1;
    balls.push({
      seq: balls.length + 1,
      over,
      ball: (state.legalBalls % 6) + 1,
      runs: 0,
      extras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      dismissedPlayerId: delivery.isWicket ? state.strikerId : null,
      fielderId: null,
      strikerId: state.strikerId,
      nonStrikerId: state.nonStrikerId,
      bowlerId: bowling[5 + (over % 2)].id,
      ...delivery,
    });
  }
  return balls;
}
