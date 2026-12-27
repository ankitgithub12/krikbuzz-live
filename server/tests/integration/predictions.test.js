import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/lib/prisma.js';
import { settlePredictions } from '../../src/services/predictions.js';
import { startTestServer } from './helpers.js';

let t;
let fans;
beforeAll(async () => {
  t = await startTestServer({ oversPerInnings: 3 });
  fans = await Promise.all(['Asha', 'Bilal', 'Chitra'].map((name) => t.user({ name })));
});
afterAll(() => t.stop());

const predict = (fan, body) => t.api.post(t.path('/predictions')).set(fan.auth).send(body);
const mine = async (fan) => (await t.api.get(t.path('/predictions')).set(fan.auth)).body;

describe('predictions', () => {
  it('requires login and valid input', async () => {
    expect((await t.api.post(t.path('/predictions')).send({ innings: 1, over: 1, bucket: '0-5' })).status).toBe(401);
    for (const bad of [{ bucket: '5-9' }, { over: 0 }, { over: 99 }, { innings: '1' }, { innings: 7 }]) {
      expect((await predict(fans[0], { innings: 1, over: 1, bucket: '0-5', ...bad })).status).toBe(400);
    }
  });

  it('accepts one prediction per over, even when sent in parallel', async () => {
    const body = { innings: 1, over: 1, bucket: '6-10' };
    const responses = await Promise.all(Array.from({ length: 6 }, () => predict(fans[0], body)));
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409, 409]);
    expect(responses.find((r) => r.status === 409).body.error.code).toBe('DUPLICATE_PREDICTION');
    expect((await predict(fans[1], { ...body, bucket: '0-5' })).status).toBe(201);
    expect((await predict(fans[2], { ...body, bucket: '11+' })).status).toBe(201);
  });

  it('locks from the first delivery, even a wide', async () => {
    const late = await t.user();
    await t.bowl('WIDE');
    const res = await predict(late, { innings: 1, over: 1, bucket: '0-5' });
    expect([res.status, res.body.error.code]).toEqual([409, 'PREDICTION_LOCKED']);
    expect((await predict(late, { innings: 1, over: 2, bucket: '0-5' })).status).toBe(201);
  });

  it('never accepts a prediction after the over started, under concurrency', async () => {
    const late = await Promise.all(Array.from({ length: 12 }, () => t.user()));
    await t.bowlMany(Array(5).fill('DOT')); // over 1 has one ball left
    await t.bowl('FOUR'); // completes over 1 with 5 runs
    const [, ...responses] = await Promise.all([
      t.bowl('DOT'), // starts over 2
      ...late.map((fan) => predict(fan, { innings: 1, over: 2, bucket: '0-5' })),
    ]);
    const start = await prisma.ball.findFirst({ where: { matchId: t.matchId, over: 2 }, orderBy: { seq: 'asc' } });
    const accepted = await prisma.prediction.findMany({ where: { matchId: t.matchId, over: 2 } });
    expect(responses.every((r) => [201, 409].includes(r.status))).toBe(true);
    // Allow for the app and database reading the clock separately.
    for (const p of accepted) expect(p.createdAt - start.createdAt).toBeLessThan(250);
  });

  it('scored over 1 with 10, 3 and 0 points', async () => {
    // 1 wide + 5 dots + four = 5 runs, so 0-5 was right
    const [a, b, c] = await Promise.all(fans.map(mine));
    expect(a.predictions[0]).toMatchObject({ status: 'SCORED', points: 3, actualRuns: 5, actualBucket: '0-5' });
    expect(b.predictions[0]).toMatchObject({ status: 'SCORED', points: 10 });
    expect(c.predictions[0]).toMatchObject({ status: 'SCORED', points: 0 });
    expect(b.summary).toEqual({ points: 10, scored: 1, exact: 1, streak: 1, bestStreak: 1 });
  });

  it('never scores twice', async () => {
    await prisma.prediction.updateMany({ where: { matchId: t.matchId, over: 1 }, data: { status: 'PENDING' } });
    const results = await Promise.all([1, 2, 3].map(() => settlePredictions(t.matchId)));
    expect(results.flat()).toEqual([]);
    expect((await mine(fans[1])).summary.points).toBe(10);
  });

  it('ranks by total points', async () => {
    for (const fan of fans) await predict(fan, { innings: 1, over: 3, bucket: '11+' });
    await t.bowlMany(Array(5).fill('DOT'));
    await t.bowlMany(Array(6).fill('SIX'));
    const { body } = await t.api.get(t.path('/leaderboard')).set(fans[2].auth);
    const top = body.leaderboard.filter((row) => fans.some((f) => f.id === row.userId));
    expect(top.map((r) => [r.name, r.points])).toEqual([['Bilal', 20], ['Asha', 13], ['Chitra', 10]]);
    expect(body.leaderboard[0].rank).toBe(1);
    expect(body.me.points).toBe(10);
    expect(JSON.stringify(body)).not.toContain('@');
  });

  it('voids overs that were never bowled', async () => {
    await predict(fans[0], { innings: 2, over: 1, bucket: '0-5' });
    await t.bowl('DOT');
    expect((await predict(fans[0], { innings: 2, over: 3, bucket: '0-5' })).status).toBe(201);
    await t.bowlMany(Array(8).fill('SIX')); // 41 + 1 to win, reached in over 2
    const { predictions } = await mine(fans[0]);
    const find = (over) => predictions.find((p) => p.innings === 2 && p.over === over);
    expect(find(1).status).toBe('SCORED');
    expect(find(3)).toMatchObject({ status: 'VOID', points: null });
  });
});
