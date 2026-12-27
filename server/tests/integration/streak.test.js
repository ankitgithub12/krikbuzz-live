import { afterAll, beforeAll, expect, it } from 'vitest';
import { startTestServer } from './helpers.js';

let t;
let fan;
beforeAll(async () => {
  t = await startTestServer();
  fan = await t.user({ name: 'Asha' });
  // Every over goes for no runs, so '0-5' is exact, '6-10' is next to it and '11+' misses.
  const picks = ['0-5', '6-10', '0-5', '0-5', '11+', '0-5', '0-5', '0-5'];
  for (const [i, bucket] of picks.entries()) {
    await t.api.post(t.path('/predictions')).set(fan.auth).send({ innings: 1, over: i + 1, bucket }).expect(201);
    await t.bowlMany(Array(6).fill('DOT'));
  }
});
afterAll(() => t.stop());

it('adds 5 points on every third scoring prediction in a row', async () => {
  const { body } = await t.api.get(t.path('/predictions')).set(fan.auth);
  const oldestFirst = body.predictions.toReversed();
  expect(oldestFirst.map((p) => p.points)).toEqual([10, 3, 10, 10, 0, 10, 10, 10]);
  expect(oldestFirst.map((p) => p.bonus)).toEqual([0, 0, 5, 0, 0, 0, 0, 5]);
  expect(body.summary).toMatchObject({ points: 73, streak: 3, bestStreak: 4, exact: 6 });
});

it('counts the bonus on the leaderboard', async () => {
  const { body } = await t.api.get(t.path('/leaderboard')).set(fan.auth);
  expect(body.leaderboard[0]).toMatchObject({ points: 73, exact: 6 });
  expect(body.me.points).toBe(73);
});
