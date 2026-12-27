import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildSnapshot, getScorecard } from '../../src/services/matches.js';
import { startTestServer } from './helpers.js';

let t;
beforeAll(async () => (t = await startTestServer({ oversPerInnings: 2 })));
afterAll(() => t.stop());

it("shows a bowler's batting figures while they are at the crease", async () => {
  await t.bowlMany(Array(12).fill('DOT'));
  const bowled = (await getScorecard(t.matchId)).innings[0].bowlers.map((b) => b.playerId);
  // The other side now bats: take wickets until one of those bowlers walks in.
  let striker;
  for (let i = 0; i < 10 && !bowled.includes(striker?.playerId); i += 1) {
    await t.bowl('WICKET');
    const snapshot = await buildSnapshot(t.matchId);
    striker = [snapshot.striker, snapshot.nonStriker].find((b) => bowled.includes(b?.playerId));
  }
  const { body } = await t.api.get(t.path(`/players/${striker.playerId}`));
  expect(body.player.status).toMatch(/On strike|At crease/);
  expect(body.player.today).toBe('0* (0) • SR 0.0');
});
