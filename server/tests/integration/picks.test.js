import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestServer } from './helpers.js';

let t;
let asha;
let bilal;
beforeAll(async () => {
  t = await startTestServer({ oversPerInnings: 8 });
  [asha, bilal] = [await t.user({ name: 'Asha' }), await t.user({ name: 'Bilal' })];
});
afterAll(() => t.stop());

const questions = async (fan) =>
  Object.fromEntries((await t.api.get(t.path('/questions')).set(fan?.auth ?? {})).body.questions.map((q) => [q.kind, q]));
const pick = async (fan, kind, choice, over = {}) => {
  const q = (await questions(fan))[kind];
  return t.api.post(t.path('/picks')).set(fan.auth).send({ kind, innings: q.innings, ref: q.ref, choice, ...over });
};

describe('match questions', () => {
  it('offers powerplay, boundary and winner questions before the first ball', async () => {
    const q = await questions();
    expect(q.POWERPLAY).toMatchObject({ innings: 1, open: true, points: 15, total: 0, mine: null });
    expect(q.BOUNDARY).toMatchObject({ innings: 1, ref: 1, points: 10 });
    expect(q.WINNER).toMatchObject({ ref: 1, open: true, points: 0 });
    expect(q.WINNER.choices).toHaveLength(2);
  });

  it('takes one pick each and shows how the crowd voted', async () => {
    const [home, away] = (await questions()).WINNER.choices;
    expect((await pick(asha, 'WINNER', home.value)).status).toBe(201);
    expect((await pick(bilal, 'WINNER', away.value)).status).toBe(201);
    expect((await pick(bilal, 'WINNER', home.value)).body.error.code).toBe('DUPLICATE_PICK');
    expect((await questions(asha)).WINNER).toMatchObject({ total: 2, mine: home.value, votes: { [home.value]: 1, [away.value]: 1 } });
  });

  it('refuses a choice the question does not offer, and visitors', async () => {
    expect((await pick(asha, 'BOUNDARY', 'TEN')).status).toBe(400);
    expect((await t.api.post(t.path('/picks')).send({ kind: 'BOUNDARY', innings: 1, ref: 1, choice: 'FOUR' })).status).toBe(401);
  });

  it('pays the boundary and powerplay picks once the overs are bowled', async () => {
    await pick(asha, 'BOUNDARY', 'FOUR');
    await pick(bilal, 'BOUNDARY', 'SIX');
    await pick(asha, 'POWERPLAY', '45-55');
    await pick(bilal, 'POWERPLAY', '56+');
    await t.bowlMany(['DOT', 'FOUR', 'SIX', 'DOT', 'DOT', 'DOT']); // over 1: the four came first
    await t.bowlMany(Array(30).fill('ONE')); // 10 + 30 = 40 after six overs
    const board = (await t.api.get(t.path('/leaderboard'))).body.leaderboard;
    expect(board.map((r) => [r.name, r.points])).toEqual([['Asha', 10], ['Bilal', 0]]);
    const mine = (await t.api.get(t.path('/predictions')).set(asha.auth)).body.summary;
    expect(mine.points).toBe(10);
  });

  it('locks the powerplay question once the third over has started', async () => {
    expect((await questions()).POWERPLAY.innings).toBe(2);
    expect((await pick(asha, 'POWERPLAY', '<45', { innings: 1 })).body.error.code).toBe('PICK_LOCKED');
  });

  it('asks who hits the next boundary, between the two batters at the crease', async () => {
    const before = (await questions()).BATTER;
    expect(before.choices).toHaveLength(2);
    expect((await pick(asha, 'BATTER', before.choices[0].value)).status).toBe(201);
    await t.bowl('FOUR');
    const after = (await questions(asha)).BATTER;
    expect(after.ref).toBe(before.ref + 1);
    expect(after.mine).toBeNull();
  });
});
