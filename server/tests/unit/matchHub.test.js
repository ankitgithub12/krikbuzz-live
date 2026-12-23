import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { MatchHub } from '../../src/realtime/matchHub.js';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

/** In-memory stand-in for the balls table with controllable read latency. */
async function setup(count, options = {}) {
  const stored = Array.from({ length: count }, (_, i) => ({ type: 'ball', seq: i + 1 }));
  const live = new Set();
  const hub = new MatchHub({
    latestSeq: async () => stored.length,
    fetchEvents: async (since, upTo, limit) => {
      const rows = stored.filter((e) => e.seq > since && e.seq <= upTo).slice(0, limit);
      await tick(options.latency ?? 0);
      return rows;
    },
    emitLive: (event) => live.forEach((send) => send(event)),
    ...options.hub,
  });
  await hub.start();
  const bowl = () => {
    const event = { type: 'ball', seq: stored.length + 1 };
    stored.push(event);
    return event;
  };
  const connect = (since) => {
    const received = [];
    const send = (event) => received.push(event);
    const done = hub.attach({ since, send, goLive: () => live.add(send), isClosed: () => false });
    return { received, done, seqs: () => received.map((e) => e.seq) };
  };
  return { hub, bowl, connect };
}

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe('reconnect replay', () => {
  it('returns 106, 107 and 108 in order for since=105', async () => {
    const { connect } = await setup(108);
    const client = connect(105);
    assert.deepEqual(await client.done, { replayed: 3, lastSeq: 108 });
    assert.deepEqual(client.seqs(), [106, 107, 108]);
  });

  it('loses and repeats nothing when balls land during replay', async () => {
    const { hub, bowl, connect } = await setup(20, { latency: 4, hub: { batchSize: 3 } });
    const clients = [];
    for (let i = 0; i < 40; i += 1) {
      clients.push({ since: i % 20, ...connect(i % 20) });
      hub.ingest(bowl());
      await tick(i % 3);
    }
    await Promise.all(clients.map((c) => c.done));
    await hub.ingest(bowl());
    for (const c of clients) assert.deepEqual(c.seqs(), range(c.since + 1, 61));
  });

  it('does not repeat events when the database is ahead of Pub/Sub', async () => {
    const { hub, bowl, connect } = await setup(5);
    const late = [bowl(), bowl()];
    const client = connect(5);
    await client.done;
    for (const event of late) await hub.ingest(event);
    await hub.ingest(bowl());
    assert.deepEqual(client.seqs(), [6, 7, 8]);
  });

  it('sends only new events when since is missing or ahead of the server', async () => {
    const { hub, bowl, connect } = await setup(5);
    const clients = [connect(null), connect(999)];
    await Promise.all(clients.map((c) => c.done));
    await hub.ingest(bowl());
    for (const c of clients) assert.deepEqual(c.seqs(), [6]);
  });

  it('caps very old clients and tells them to resync', async () => {
    const { connect } = await setup(30, { hub: { maxReplay: 10 } });
    const client = connect(0);
    await client.done;
    assert.deepEqual(client.received[0], { type: 'resync', fromSeq: 20 });
    assert.deepEqual(client.seqs().slice(1), range(21, 30));
  });
});

describe('live ordering', () => {
  it('repairs duplicated, reordered and dropped Pub/Sub messages', async () => {
    const { hub, bowl, connect } = await setup(0);
    const client = connect(0);
    await client.done;
    const events = Array.from({ length: 6 }, bowl);
    for (const i of [0, 0, 2, 1, 5, 3]) await hub.ingest(events[i]); // 5th never arrives
    assert.deepEqual(client.seqs(), range(1, 6));
  });
});
