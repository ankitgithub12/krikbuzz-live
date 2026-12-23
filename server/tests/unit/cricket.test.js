import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { describeResult, formatOvers, isLegalDelivery, runRate } from '../../src/domain/cricket.js';
import { batting, board, innings } from './helpers.js';

const dot = { runs: 0 };
const wide = { extras: 1, extraType: 'WIDE' };
const noBall = { extras: 1, extraType: 'NO_BALL' };

describe('legal and illegal deliveries', () => {
  it('treats only wides and no-balls as illegal', () => {
    assert.equal(isLegalDelivery('WIDE'), false);
    assert.equal(isLegalDelivery('NO_BALL'), false);
    for (const type of [null, 'BYE', 'LEG_BYE']) assert.equal(isLegalDelivery(type), true);
  });

  it('adds extras without advancing the over for illegal balls', () => {
    const state = board(innings([dot, wide, noBall, { extras: 1, extraType: 'BYE' }, { extras: 2, extraType: 'LEG_BYE' }]));
    assert.equal(state.runs, 5);
    assert.equal(state.overs, '0.3');
    assert.deepEqual(state.extras, { wides: 1, noBalls: 1, byes: 1, legByes: 2, total: 5 });
  });

  it('needs six legal balls to finish an over', () => {
    const balls = innings([dot, dot, dot, dot, dot, wide, dot, dot]);
    assert.deepEqual(balls.map((b) => `${b.over}.${b.ball}`), ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1.6', '2.1']);
  });
});

describe('scoreboard', () => {
  it('shows overs in cricket notation', () => {
    assert.deepEqual([0, 5, 6, 27, 120].map(formatOvers), ['0.0', '0.5', '1.0', '4.3', '20.0']);
  });

  it('uses legal deliveries for run rate', () => {
    assert.equal(runRate(0, 0), 0);
    assert.equal(runRate(30, 27), 6.67);
    assert.equal(board(innings([wide, { runs: 6 }])).runRate, 42);
  });

  it('rotates strike on odd runs, byes and at the end of an over', () => {
    const [a, b] = batting;
    assert.equal(board(innings([{ runs: 1 }])).strikerId, b.id);
    assert.equal(board(innings([{ runs: 2 }])).strikerId, a.id);
    assert.equal(board(innings([wide])).strikerId, a.id);
    assert.equal(board(innings([{ extras: 1, extraType: 'LEG_BYE' }])).strikerId, b.id);
    assert.equal(board(innings(Array(6).fill(dot))).strikerId, b.id);
    assert.equal(board(innings([...Array(5).fill(dot), { runs: 1 }])).strikerId, a.id);
  });

  it('credits batters and bowlers correctly', () => {
    const state = board(innings([{ runs: 4 }, wide, { runs: 6, ...noBall }, { extras: 4, extraType: 'BYE' }]));
    const [striker] = state.batters;
    assert.deepEqual([striker.runs, striker.balls, striker.fours, striker.sixes], [10, 3, 1, 1]);
    assert.equal(state.bowlers[0].runs, 12, 'byes are not charged to the bowler');
    assert.equal(state.runs, 16);
  });

  it('brings in the next batter and resets the partnership after a wicket', () => {
    const state = board(innings([{ runs: 2 }, { isWicket: true, wicketType: 'BOWLED' }]));
    assert.equal(state.wickets, 1);
    assert.equal(state.strikerId, batting[2].id);
    assert.deepEqual(state.partnership, { runs: 0, balls: 0 });
    assert.equal(state.bowlers[0].wickets, 1);
    assert.equal(state.fallOfWickets[0].runs, 2);
  });

  it('does not credit a run out to the bowler', () => {
    const state = board(innings([{ isWicket: true, wicketType: 'RUN_OUT' }]));
    assert.equal(state.wickets, 1);
    assert.equal(state.bowlers[0].wickets, 0);
  });

  it('counts a maiden despite byes, but not with a wide', () => {
    const five = Array(5).fill(dot);
    assert.equal(board(innings([...five, { extras: 1, extraType: 'BYE' }])).bowlers[0].maidens, 1);
    assert.equal(board(innings([...five, wide, dot])).bowlers[0].maidens, 0);
  });

  it('ends an innings on overs, wickets or target', () => {
    assert.equal(board(innings(Array(6).fill(dot), { maxOvers: 1 }), { maxOvers: 1 }).completedBy, 'OVERS');
    assert.equal(board(innings(Array(10).fill({ isWicket: true, wicketType: 'BOWLED' }))).completedBy, 'ALL_OUT');
    assert.equal(board(innings([{ runs: 4 }]), { target: 4 }).completedBy, 'TARGET');
  });

  it('describes results', () => {
    const done = (runs, wickets) => ({ runs, wickets, isComplete: true });
    const teams = { firstTeam: 'A', secondTeam: 'B' };
    assert.equal(describeResult({ first: done(150, 5), second: done(151, 9), ...teams }), 'B won by 1 wicket');
    assert.equal(describeResult({ first: done(150, 5), second: done(140, 10), ...teams }), 'A won by 10 runs');
    assert.equal(describeResult({ first: done(150, 5), second: done(150, 10), ...teams }), 'Match tied');
  });
});
