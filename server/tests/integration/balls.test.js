import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/lib/prisma.js';
import { buildSnapshot } from '../../src/services/matches.js';
import { startTestServer } from './helpers.js';

let t;
beforeAll(async () => (t = await startTestServer({ oversPerInnings: 2 })));
afterAll(() => t.stop());

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const seqs = async (query) => (await t.api.get(t.path(`/balls${query}`))).body.balls.map((b) => b.seq);

describe('ball storage and sequence numbers', () => {
  it('starts with an empty match', async () => {
    const { body } = await t.api.get(t.path());
    expect(body.match).toMatchObject({ lastSeq: 0, innings: null, nextOver: { innings: 1, over: 1 } });
    expect((await t.api.get(t.path('/balls'))).body).toEqual({ balls: [] });
  });

  it('stores a delivery with the documented event shape', async () => {
    const event = await t.bowl('FOUR');
    expect(event).toMatchObject({ type: 'ball', seq: 1, matchId: t.matchId, innings: 1, runs: 4, over: 1, ball: 1 });
    expect(new Date(event.timestamp).toISOString()).toBe(event.timestamp);
    const { body } = await t.api.get(t.path('/balls?since=0'));
    expect(body.balls[0]).toEqual(event);
  });

  it('gives gapless unique numbers when balls are bowled at the same time', async () => {
    await Promise.all(range(1, 5).map(() => t.bowl('WIDE')));
    expect(await seqs('?since=0')).toEqual(range(1, 6));
  });

  it('bowls once when several engines tick together', async () => {
    const results = await Promise.all(range(1, 5).map(() => t.engine.bowl({ outcome: 'DOT', minGapMs: 5000 })));
    expect(results.filter(Boolean)).toHaveLength(0);
    expect(await seqs('?since=0')).toHaveLength(6);
  });

  it('filters by since and validates it', async () => {
    expect(await seqs('?since=4')).toEqual([5, 6]);
    expect(await seqs('?since=6')).toEqual([]);
    expect(await seqs('?since=0&limit=2')).toEqual([1, 2]);
    expect(await seqs('?limit=2')).toEqual([5, 6]);
    expect((await t.api.get(t.path('/balls?since=abc'))).status).toBe(400);
    expect((await t.api.get('/api/matches/missing/balls?since=1')).status).toBe(404);
  });

  it('calculates the scoreboard from stored balls', async () => {
    const { innings } = (await t.api.get(t.path())).body.match;
    const stored = await prisma.ball.findMany({ where: { matchId: t.matchId } });
    expect(innings.runs).toBe(stored.reduce((sum, b) => sum + b.runs + b.extras, 0));
    expect(innings.overs).toBe('0.1');
    expect(innings.extras.wides).toBe(stored.reduce((sum, b) => sum + b.extras, 0));
  });

  it('moves through both innings and on to the next game', async () => {
    await t.bowlMany(Array(11).fill('DOT'));
    let snapshot = await buildSnapshot(t.matchId);
    expect(snapshot.innings).toMatchObject({ number: 1, overs: '2.0', isComplete: true });
    expect(snapshot.nextOver).toEqual({ innings: 2, over: 1 });
    const { runs } = snapshot.innings;

    await t.bowl('DOT');
    snapshot = await buildSnapshot(t.matchId);
    expect(snapshot.innings).toMatchObject({ number: 2, ordinal: 2, target: runs + 1, runs: 0 });
    expect(snapshot.previousInnings.runs).toBe(runs);

    await t.bowlMany(Array(11).fill('DOT'));
    snapshot = await buildSnapshot(t.matchId);
    expect(snapshot.result).toMatch(/won by \d+ runs/);

    const next = await t.bowl('SIX');
    expect(next).toMatchObject({ innings: 3, over: 1, ball: 1, seq: snapshot.lastSeq + 1 });
    expect((await buildSnapshot(t.matchId))).toMatchObject({ game: 2, previousInnings: null });
    const card = (await t.api.get(t.path('/scorecard'))).body;
    expect(card.innings[0].batters[0]).toMatchObject({ runs: 6, sixes: 1 });
  });
});
