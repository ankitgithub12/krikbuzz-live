import { beforeEach, describe, expect, it } from 'vitest';
import { ballLabel, describeBall } from '../src/lib/cricket.js';
import { useMatch } from '../src/stores/match.js';

const ball = (seq) => ({ type: 'ball', seq, commentary: null });
const store = () => useMatch.getState();

describe('live match store', () => {
  beforeEach(() => store().reset());

  it('ignores repeated and late balls', () => {
    store().startFrom(105);
    for (const seq of [106, 107, 107, 106, 108]) store().applyBall(ball(seq));
    expect(store().balls.map((b) => b.seq)).toEqual([106, 107, 108]);
    expect(store().lastSeq).toBe(108);
  });

  it('attaches commentary to its ball', () => {
    store().applyBall(ball(1));
    store().applyBall(ball(2));
    store().applyCommentary({ seq: 1, text: 'Four!', source: 'AI' });
    expect(store().balls[0].commentary.text).toBe('Four!');
    expect(store().balls[1].commentary).toBeNull();
  });

  it('never goes back to an older score', () => {
    store().applySnapshot({ lastSeq: 9, status: 'LIVE' });
    store().applySnapshot({ lastSeq: 8, status: 'LIVE' });
    expect(store().snapshot.lastSeq).toBe(9);
    store().applySnapshot({ lastSeq: 9, status: 'PAUSED' });
    expect(store().snapshot.status).toBe('PAUSED');
  });
});

describe('ball labels', () => {
  const plain = { runs: 0, extras: 0, extraType: null, isWicket: false };
  it('distinguishes extras from runs', () => {
    expect(ballLabel({ ...plain, runs: 4 })).toBe('4');
    expect(ballLabel({ ...plain, extras: 1, extraType: 'WIDE' })).toBe('wd');
    expect(ballLabel({ ...plain, extras: 2, extraType: 'LEG_BYE' })).toBe('2lb');
    expect(ballLabel({ ...plain, isWicket: true })).toBe('W');
    expect(describeBall({ ...plain, runs: 1 })).toBe('1 run');
  });
});
