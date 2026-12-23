import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { nextDelivery, OUTCOMES } from '../../src/domain/simulator.js';
import { board, bowling, seededRng } from './helpers.js';

function simulate(seed) {
  const rng = seededRng(seed);
  const balls = [];
  let state = board(balls);
  while (!state.isComplete) {
    balls.push({ seq: balls.length + 1, ...nextDelivery({ state, bowling, maxOvers: 20, rng }) });
    state = board(balls);
  }
  return { balls, state };
}

describe('simulator', () => {
  it('always finishes a lawful innings', () => {
    const kinds = new Set();
    for (let seed = 1; seed <= 150; seed += 1) {
      const { balls, state } = simulate(seed);
      balls.forEach((b) => kinds.add(b.isWicket ? 'WICKET' : (b.extraType ?? b.runs)));
      assert.equal(state.runs, balls.reduce((sum, b) => sum + b.runs + b.extras, 0));
      assert.equal(state.legalBalls, balls.filter((b) => b.isLegal).length);
      assert.ok(state.legalBalls <= 120 && state.wickets <= 10);
      assert.ok(state.bowlers.every((b) => b.legalBalls <= 24), 'four-over limit');
      const byOver = Map.groupBy(balls, (b) => b.over);
      let previous = null;
      for (const over of byOver.values()) {
        assert.equal(new Set(over.map((b) => b.bowlerId)).size, 1, 'one bowler per over');
        assert.notEqual(over[0].bowlerId, previous, 'no consecutive overs');
        previous = over[0].bowlerId;
      }
    }
    for (const kind of [0, 1, 2, 3, 4, 6, 'WICKET', 'WIDE', 'NO_BALL', 'BYE', 'LEG_BYE']) {
      assert.ok(kinds.has(kind), `never produced ${kind}`);
    }
  });

  it('can be told which outcome to bowl', () => {
    for (const outcome of OUTCOMES) {
      const d = nextDelivery({ state: board([]), bowling, maxOvers: 20, rng: seededRng(3), outcome });
      if (outcome === 'WICKET') assert.equal(d.isWicket, true);
      if (outcome === 'SIX') assert.equal(d.runs, 6);
      if (outcome === 'WIDE') assert.deepEqual([d.extraType, d.isLegal], ['WIDE', false]);
    }
  });

  it('allows only run outs on a free hit', () => {
    const rng = seededRng(9);
    const first = { seq: 1, ...nextDelivery({ state: board([]), bowling, maxOvers: 20, rng, outcome: 'NO_BALL' }) };
    const state = board([first]);
    assert.equal(state.freeHit, true);
    for (let i = 0; i < 50; i += 1) {
      assert.equal(nextDelivery({ state, bowling, maxOvers: 20, rng, outcome: 'WICKET' }).wicketType, 'RUN_OUT');
    }
  });
});
