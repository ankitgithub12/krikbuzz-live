import { describe, expect, it } from 'vitest';
import { winProbability } from '../../src/domain/winProbability.js';

const innings = (extra) => ({ runs: 0, wickets: 0, legalBalls: 0, target: null, isComplete: false, ...extra });

describe('win estimate', () => {
  it('rises for a fast start and falls as wickets go', () => {
    const fast = winProbability(innings({ runs: 90, legalBalls: 48 }), 20);
    const slow = winProbability(innings({ runs: 40, wickets: 5, legalBalls: 48 }), 20);
    expect(fast).toBeGreaterThan(50);
    expect(slow).toBeLessThan(50);
  });

  it('is certain only once the chase is decided', () => {
    expect(winProbability(innings({ runs: 151, target: 150, legalBalls: 100, isComplete: true }), 20)).toBe(100);
    expect(winProbability(innings({ runs: 100, wickets: 10, target: 150, legalBalls: 100, isComplete: true }), 20)).toBe(0);
    const tight = winProbability(innings({ runs: 10, wickets: 9, target: 200, legalBalls: 110 }), 20);
    expect(tight).toBe(1);
  });
});
