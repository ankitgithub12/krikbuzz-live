import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { gemini } from '../setup.js';
import { startTestServer, waitFor } from './helpers.js';

let t;
let asha;
let bilal;
beforeAll(async () => {
  t = await startTestServer();
  [asha, bilal] = [await t.user({ name: 'Asha' }), await t.user({ name: 'Bilal' })];
});
beforeEach(() => (gemini.reply = () => ({ json: { decision: 'ALLOWED' } })));
afterAll(() => t.stop());

const say = (fan, body) => t.api.post(t.path('/chat')).set(fan.auth).send(body);
const list = async (fan) => (await t.api.get(t.path('/chat')).set(fan?.auth ?? {})).body.messages;
const react = (fan, id, kind) => t.api.post(t.path(`/chat/${id}/reactions`)).set(fan?.auth ?? {}).send({ kind });

describe('dugouts', () => {
  it('records which side a message came from', async () => {
    expect((await say(asha, { text: 'Go Mumbai', teamId: 'mariners' })).body.message.teamId).toBe('mariners');
    expect((await say(bilal, { text: 'Hello all' })).body.message.teamId).toBeNull();
    expect((await list()).map((m) => m.teamId)).toEqual(['mariners', null]);
  });

  it('refuses a team that is not playing', async () => {
    expect((await say(asha, { text: 'Hi', teamId: 'nobody' })).status).toBe(400);
  });
});

describe('reactions', () => {
  it('counts one of each kind per fan and takes it back on a second press', async () => {
    const [message] = await list();
    expect((await react(asha, message.id, 'fire')).body.reactions).toEqual({ fire: 1 });
    expect((await react(bilal, message.id, 'fire')).body.reactions).toEqual({ fire: 2 });
    expect((await react(bilal, message.id, 'like')).body.reactions).toEqual({ fire: 2, like: 1 });
    expect((await react(bilal, message.id, 'fire')).body.reactions).toEqual({ fire: 1, like: 1 });
    expect((await list(bilal))[0]).toMatchObject({ reactions: { fire: 1, like: 1 }, mine: ['like'] });
    expect((await list())[0].mine).toEqual([]);
  });

  it('needs a login, a known kind and a message from this match', async () => {
    const [message] = await list();
    expect((await react(null, message.id, 'fire')).status).toBe(401);
    expect((await react(asha, message.id, 'poo')).status).toBe(400);
    expect((await react(asha, '00000000-0000-0000-0000-000000000000', 'fire')).status).toBe(404);
  });
});

describe('who is online', () => {
  it('counts the connections watching the match', async () => {
    const online = async () => (await t.api.get(t.path('/online'))).body.online;
    expect(await online()).toBe(0);
    const ws = new WebSocket(`${t.base.replace('http', 'ws')}/ws?matchId=${t.matchId}`);
    await waitFor(async () => (await online()) === 1);
    ws.close();
    await waitFor(async () => (await online()) === 0);
  });
});
