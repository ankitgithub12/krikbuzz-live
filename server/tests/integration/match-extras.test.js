import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../src/lib/prisma.js';
import { startTestServer } from './helpers.js';

let t;
beforeEach(async () => (t = await startTestServer()));
afterEach(() => t.stop());

const simulate = (who, action) => t.api.post(t.path('/simulate')).set(who.auth).send({ action });
const snapshot = async () => (await t.api.get(t.path())).body.match;

describe('restarting the match', () => {
  it('is for admins only', async () => {
    expect((await simulate(await t.user(), 'restart')).status).toBe(403);
  });

  it('starts a new game, keeps the old balls and lets fans keep playing', async () => {
    const [admin, fan] = [await t.user({ role: 'ADMIN' }), await t.user()];
    await t.bowlMany(['FOUR', 'ONE']);
    await t.api.post(t.path('/predictions')).set(fan.auth).send({ innings: 1, over: 2, bucket: '0-5' });
    const skipped = { kind: 'POWERPLAY', innings: 2, ref: 0, choice: '<45' };
    await prisma.pick.create({
      data: { userId: fan.id, matchId: t.matchId, inningsNumber: skipped.innings, kind: skipped.kind, ref: 0, choice: skipped.choice },
    });

    expect((await simulate(admin, 'restart')).status).toBe(200);

    const after = await snapshot();
    expect(after).toMatchObject({ game: 2, status: 'LIVE', lastSeq: 2, result: null });
    expect(after.innings).toMatchObject({ number: 3, runs: 0, wickets: 0, legalBalls: 0 });
    expect(await prisma.ball.count({ where: { matchId: t.matchId } })).toBe(2);
    // Questions about an innings that will now never happen are not counted.
    expect((await prisma.pick.findFirst({ where: { matchId: t.matchId } })).status).toBe('VOID');
    expect((await prisma.prediction.findFirst({ where: { matchId: t.matchId } })).status).toBe('VOID');

    const answer = await t.api.post(t.path('/picks')).set(fan.auth).send({ kind: 'BOUNDARY', innings: 3, ref: 1, choice: 'SIX' });
    expect(answer.status).toBe(201);
    expect((await t.bowl('TWO')).innings).toBe(3);
  });

  it('says a game given up during the chase had no result', async () => {
    const admin = await t.user({ role: 'ADMIN' });
    await t.bowlMany(['FOUR', ...Array(10).fill('WICKET'), 'ONE']);
    await simulate(admin, 'restart');
    expect((await snapshot()).previousGame).toMatchObject({ game: 1, result: 'No result: the match was restarted', runs: 1 });
  });

  it('does not skip another game when pressed twice', async () => {
    const admin = await t.user({ role: 'ADMIN' });
    await t.bowl('ONE');
    await simulate(admin, 'restart');
    await simulate(admin, 'restart');
    expect((await snapshot()).innings.number).toBe(3);
  });
});

it('tells a fan their streak and how many fans are ranked, for sharing', async () => {
  const fan = await t.user();
  await t.api.post(t.path('/predictions')).set(fan.auth).send({ innings: 1, over: 1, bucket: '0-5' });
  await t.bowlMany(['ONE', 'ONE', 'DOT', 'DOT', 'DOT', 'DOT']);
  const { me } = (await t.api.get(t.path('/leaderboard')).set(fan.auth)).body;
  expect(me).toMatchObject({ rank: 1, points: 10, exact: 1, streak: 1, fans: 1 });
});

it('gives the run rate after each over, counting legal balls only', async () => {
  await t.bowlMany(['FOUR', 'WIDE', 'ONE', 'ONE']);
  const [over] = (await t.api.get(t.path('/scorecard'))).body.innings[0].overSummaries;
  expect(over).toMatchObject({ total: 7, runRate: 14 });
});
