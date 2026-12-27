import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSnapshot } from '../../src/services/matches.js';
import { startTestServer } from './helpers.js';

let t;
beforeAll(async () => (t = await startTestServer({ oversPerInnings: 1 })));
afterAll(() => t.stop());

const get = async (path) => (await t.api.get(t.path(path))).body;

describe('data behind the match pages', () => {
  it('records the score and batters at the end of each over', async () => {
    await t.bowlMany(['FOUR', 'ONE', 'DOT', 'DOT', 'DOT', 'SIX']);
    const [over] = (await get('/scorecard')).innings[0].overSummaries;
    expect(over.end).toMatchObject({ runs: 11, wickets: 0 });
    expect(over.end.batters.map((b) => b.runs).sort((a, b) => a - b)).toEqual([5, 6]);
  });

  it('adds boundaries, projection, estimate and the previous game to the snapshot', async () => {
    let snapshot = await buildSnapshot(t.matchId);
    expect(snapshot.innings).toMatchObject({ fours: 1, sixes: 1, projected: 11 });
    expect(snapshot.previousGame).toBeNull();
    await t.bowlMany(Array(6).fill('DOT')); // chase fails: game 1 is over
    await t.bowl('TWO'); // game 2 starts
    snapshot = await buildSnapshot(t.matchId);
    expect(snapshot.previousGame).toMatchObject({ game: 1, result: expect.stringContaining('won by 11 runs') });
    expect(snapshot.winProbability).toEqual(expect.any(Number));
  });

  it('shows how the crowd predicted an over', async () => {
    const [a, b] = [await t.user(), await t.user()];
    const { nextOver } = await buildSnapshot(t.matchId);
    const target = { innings: nextOver.innings, over: nextOver.over };
    for (const [fan, bucket] of [[a, '0-5'], [b, '11+']]) {
      await t.api.post(t.path('/predictions')).set(fan.auth).send({ ...target, bucket });
    }
    const split = await get(`/crowd?innings=${target.innings}&over=${target.over}`);
    expect(split).toEqual({ total: 2, buckets: { '0-5': 1, '6-10': 0, '11+': 1 } });
  });

  it('lists both squads', async () => {
    const { teams } = await get('/squads');
    expect(teams.map((team) => team.players.length)).toEqual([11, 11]);
  });

  it('builds a player profile from recorded balls only', async () => {
    const player = (await get('/players/mariners-1')).player;
    expect(player).toMatchObject({ name: 'Aarav Deshpane', team: 'Mumbai Mariners', role: 'batter' });
    expect(player.kpis[0]).toEqual({ label: 'Matches', value: '2' });
    expect(player.headers).toHaveLength(5);
    expect(player.rows[0]).toHaveLength(8);
    expect((await t.api.get(t.path('/players/nobody'))).status).toBe(404);
  });
});
