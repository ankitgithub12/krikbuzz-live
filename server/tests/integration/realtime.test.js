import { io } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startTestServer, waitFor } from './helpers.js';

let t;
const open = [];
beforeAll(async () => (t = await startTestServer()));
afterEach(() => open.splice(0).forEach((c) => c.close()));
afterAll(() => t.stop());

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Socket.IO client, as used by the web app. */
function connect(since, options = {}) {
  const socket = io(t.base, { path: '/ws', transports: ['websocket'], forceNew: true, query: { matchId: t.matchId, ...(since !== undefined && { since }) }, ...options });
  const balls = [];
  socket.on('ball', (event) => balls.push({ ...event, receivedAt: Date.now() }));
  open.push(socket);
  const ready = new Promise((resolve, reject) => {
    socket.on('ready', resolve);
    socket.on('connect_error', reject);
  });
  return { socket, balls, ready, seqs: () => balls.map((b) => b.seq) };
}

/** Plain WebSocket client on /ws?matchId=...&since=... */
function connectRaw(query) {
  const ws = new WebSocket(`${t.base.replace('http', 'ws')}/ws?${new URLSearchParams(query)}`);
  const events = [];
  ws.on('message', (data) => events.push(JSON.parse(data)));
  open.push(ws);
  const ready = new Promise((resolve, reject) => {
    ws.on('message', (data) => JSON.parse(data).type === 'ready' && resolve());
    ws.on('error', reject);
    ws.on('close', (code) => reject(new Error(`closed ${code}`)));
  });
  ready.catch(() => {});
  return { ws, events, ready, seqs: () => events.filter((e) => e.type === 'ball').map((e) => e.seq) };
}

describe('live broadcast', () => {
  it('sends every ball to 50 clients within a second, in order', async () => {
    const clients = Array.from({ length: 50 }, (_, i) => (i % 2 ? connect(0) : null) ?? connectRaw({ matchId: t.matchId, since: 0 }));
    await Promise.all(clients.map((c) => c.ready));
    await t.bowlMany(['ONE', 'FOUR', 'WIDE', 'DOT', 'SIX']);
    await waitFor(() => clients.every((c) => c.seqs().length >= 5));
    for (const c of clients) expect(c.seqs()).toEqual(range(1, 5));
    for (const c of clients.filter((x) => x.balls)) {
      for (const ball of c.balls) expect(ball.receivedAt - Date.parse(ball.timestamp)).toBeLessThan(1000);
    }
  });

  it('sends the server-calculated score', async () => {
    const { socket, ready } = connect();
    const scores = [];
    socket.on('score', (event) => scores.push(event.snapshot));
    await ready;
    const { seq } = await t.bowl('TWO');
    const snapshot = await waitFor(() => scores.find((s) => s.lastSeq === seq));
    expect(snapshot.innings.runs).toBe(14);
  });
});

describe('reconnect replay', () => {
  it('returns exactly the missed balls for since=N on both protocols', async () => {
    const { seq: last } = await t.bowl('DOT');
    const missed = (await t.bowlMany(['ONE', 'WICKET', 'NO_BALL'])).map((e) => e.seq);
    expect(missed).toEqual(range(last + 1, last + 3));

    const [socketIo, raw] = [connect(last), connectRaw({ matchId: t.matchId, since: last })];
    await Promise.all([socketIo.ready, raw.ready]);
    expect(socketIo.seqs()).toEqual(missed);
    expect(raw.seqs()).toEqual(missed);
    expect(raw.events[0]).toMatchObject({ type: 'ball', matchId: t.matchId, innings: 1, runs: expect.any(Number) });
  });

  it('recovers after a dropped connection using the latest since', async () => {
    let since = 0;
    const client = connect(undefined, { auth: (send) => send({ since }), query: { matchId: t.matchId }, reconnectionDelay: 200 });
    client.socket.on('ball', (event) => (since = event.seq));
    await client.ready;
    const back = new Promise((resolve) => client.socket.once('disconnect', () => client.socket.once('ready', resolve)));
    client.socket.io.engine.close(); // network drop, not a clean disconnect
    const [{ seq }] = await t.bowlMany(['ONE', 'TWO', 'SIX']);
    await back;
    const after = await t.bowl('DOT');
    await waitFor(() => client.seqs().includes(after.seq));
    expect(client.seqs()).toEqual(range(1, seq + 3));
  });

  it('neither loses nor repeats balls bowled during replay', async () => {
    const clients = [];
    const bowling = t.bowlMany(Array(25).fill('DOT'));
    for (let i = 0; i < 24; i += 1) {
      clients.push({ since: i % 8, ...(i % 2 ? connect(i % 8) : connectRaw({ matchId: t.matchId, since: i % 8 })) });
      await new Promise((resolve) => setTimeout(resolve, 8));
    }
    const last = (await bowling).at(-1).seq;
    await waitFor(() => clients.every((c) => c.seqs().at(-1) === last));
    for (const c of clients) expect(c.seqs()).toEqual(range(c.since + 1, last));
  });

  it('rejects unknown matches and bad parameters', async () => {
    await expect(connect(0, { query: { matchId: 'missing' }, reconnection: false }).ready).rejects.toThrow('MATCH_NOT_FOUND');
    await expect(connect('abc', { reconnection: false }).ready).rejects.toThrow('INVALID_PARAMETERS');
    await expect(connectRaw({ matchId: 'missing' }).ready).rejects.toThrow('closed 4404');
    await expect(connectRaw({ matchId: t.matchId, since: '-1' }).ready).rejects.toThrow('400');
  });
});
