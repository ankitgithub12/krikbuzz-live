import { afterAll, beforeAll, expect, it } from 'vitest';
import { startTestServer } from './helpers.js';

let t;
let asha;
let bilal;
beforeAll(async () => {
  t = await startTestServer({ oversPerInnings: 2 });
  [asha, bilal] = [await t.user({ name: 'Asha' }), await t.user({ name: 'Bilal' })];
  const predict = (fan, innings, over, bucket) =>
    t.api.post(t.path('/predictions')).set(fan.auth).send({ innings, over, bucket }).expect(201);

  // Game 1: every over goes for no runs, so only '0-5' is exact.
  for (const [innings, over, a, b] of [[1, 1, '0-5', '0-5'], [1, 2, '11+', '0-5'], [2, 1, '0-5', '6-10']]) {
    await predict(asha, innings, over, a);
    await predict(bilal, innings, over, b);
    await t.bowlMany(Array(6).fill('DOT'));
  }
  await t.bowl('SIX'); // wins the chase
  // Game 2, first over.
  await predict(asha, 3, 1, '6-10');
  await t.bowlMany(Array(6).fill('DOT'));
});
afterAll(() => t.stop());

const board = async (query, fan) => (await t.api.get(t.path(`/leaderboard${query}`)).set(fan?.auth ?? {})).body;
const pick = (rows) => rows.map(({ name, points, exact, predictions, streak, games }) => ({ name, points, exact, predictions, streak, games }));

it('gives each row its exact hits, current streak and games played', async () => {
  const { leaderboard } = await board('');
  expect(pick(leaderboard)).toEqual([
    // Newest first: Bilal 3, 10, 10 (three in a row, so +5). Asha 3, 10, 0, 10.
    { name: 'Bilal', points: 28, exact: 2, predictions: 3, streak: 3, games: 1 },
    { name: 'Asha', points: 23, exact: 2, predictions: 4, streak: 2, games: 2 },
  ]);
});

it('can rank one game on its own', async () => {
  const first = await board('?game=1', bilal);
  expect(first.leaderboard.map((r) => [r.name, r.points, r.rank])).toEqual([['Bilal', 28, 1], ['Asha', 20, 2]]);
  expect(first.me).toMatchObject({ rank: 1, points: 28, predictions: 3 });

  const second = await board('?game=2', bilal);
  expect(pick(second.leaderboard)).toEqual([{ name: 'Asha', points: 3, exact: 0, predictions: 1, streak: 1, games: 1 }]);
  expect(second.me).toBeNull();
});

it('refreshes a game ranking as soon as another over is scored', async () => {
  await board('?game=2');
  await t.api.post(t.path('/predictions')).set(bilal.auth).send({ innings: 3, over: 2, bucket: '0-5' }).expect(201);
  await t.bowlMany(Array(6).fill('DOT'));
  expect((await board('?game=2')).leaderboard.map((r) => r.name)).toEqual(['Bilal', 'Asha']);
});

it('rejects a game number that is not a positive whole number', async () => {
  expect((await t.api.get(t.path('/leaderboard?game=0'))).status).toBe(400);
});

it("totals a fan's current and best streak over every prediction", async () => {
  const { body } = await t.api.get(t.path('/predictions')).set(asha.auth);
  // Oldest first: 10, 0, 10, 3.
  expect(body.summary).toMatchObject({ scored: 4, exact: 2, streak: 2, bestStreak: 2 });
});
