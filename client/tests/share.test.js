import { describe, expect, it } from 'vitest';
import { shareText } from '../src/lib/share.js';

describe('the message a fan shares', () => {
  it('gives rank, points and the current streak', () => {
    expect(shareText({ rank: 3, points: 45, exact: 4, streak: 2 }, 12)).toBe(
      "I'm ranked #3 of 12 on Krikbuzz Live with 45 points (4 exact overs, 2 in a row). Can you beat me?",
    );
  });

  it('leaves out a streak of nothing and counts one properly', () => {
    expect(shareText({ rank: 1, points: 1, exact: 1, streak: 0 }, 1)).toBe(
      "I'm ranked #1 of 1 on Krikbuzz Live with 1 point (1 exact over). Can you beat me?",
    );
  });
});
