/**
 * Opens real Socket.IO clients and checks that every one of them receives every
 * ball, in order, within a second.
 *
 *   npm run load:sockets
 *   BASE_URL=https://your-app.example CLIENTS=50 SECONDS=45 npm run load:sockets
 *
 * Thousands of clients: they connect in batches, and the server needs
 * WS_MAX_PER_IP raised, since they all come from one address.
 *
 * Latency compares the ball's database timestamp with this machine's clock, so
 * against a remote server it includes any difference between the two clocks.
 */
import { io } from 'socket.io-client';

const { BASE_URL = 'http://127.0.0.1:4000', MATCH_ID = 'demo' } = process.env;
const CLIENTS = Number(process.env.CLIENTS ?? 50);
const SECONDS = Number(process.env.SECONDS ?? 45);
const MAX_LATENCY_MS = 1000;
const MAX_GAP_MS = 3000;
const CONNECT_BATCH = Number(process.env.CONNECT_BATCH ?? 100);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function connect() {
  const socket = io(BASE_URL, { path: '/ws', transports: ['websocket'], forceNew: true, query: { matchId: MATCH_ID } });
  const client = { socket, startSeq: null, balls: [] };
  socket.on('ball', (event) => {
    const at = Date.parse(event.timestamp);
    client.balls.push({ seq: event.seq, at, latency: Date.now() - at });
  });
  client.ready = new Promise((resolve, reject) => {
    socket.on('ready', ({ lastSeq }) => {
      client.startSeq = lastSeq;
      resolve();
    });
    setTimeout(() => reject(new Error('A client could not connect within 30s.')), 30_000).unref();
  });
  return client;
}

// In batches: opening thousands at the same instant tests the connect rate, not delivery.
const clients = [];
while (clients.length < CLIENTS) {
  const batch = Array.from({ length: Math.min(CONNECT_BATCH, CLIENTS - clients.length) }, connect);
  clients.push(...batch);
  await Promise.all(batch.map((c) => c.ready));
}
console.log(`${CLIENTS} clients connected. Listening for ${SECONDS}s...`);
await wait(SECONDS * 1000);
const endSeq = clients.reduce((max, c) => Math.max(max, c.balls.at(-1)?.seq ?? 0), 0);
await wait(MAX_LATENCY_MS);
clients.forEach((c) => c.socket.close());

const problems = [];
clients.forEach((c, index) => {
  const seqs = c.balls.map((b) => b.seq).filter((s) => s <= endSeq);
  const expected = Array.from({ length: Math.max(0, endSeq - c.startSeq) }, (_, i) => c.startSeq + 1 + i);
  if (seqs.join() !== expected.join()) {
    problems.push(`client ${index}: expected ${expected.length} balls in order, got ${seqs.length}`);
  }
});

const latencies = clients.flatMap((c) => c.balls.map((b) => b.latency)).sort((a, b) => a - b);
const quantile = (q) => latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * q))];
const { balls } = clients.reduce((a, b) => (b.balls.length > a.balls.length ? b : a));
const gaps = balls.slice(1).map((b, i) => b.at - balls[i].at);

if (latencies.length === 0) problems.push('No balls were received. Is the simulator paused?');
if (quantile(1) > MAX_LATENCY_MS) problems.push(`slowest delivery took ${quantile(1)}ms`);
if (Math.max(0, ...gaps) > MAX_GAP_MS) problems.push(`longest gap between balls was ${Math.max(...gaps)}ms`);

console.log({
  balls: balls.length,
  deliveries: latencies.length,
  latencyMs: { p50: quantile(0.5), p95: quantile(0.95), p99: quantile(0.99), max: quantile(1) },
  gapMs: { min: Math.min(...gaps), max: Math.max(...gaps) },
});
console.log(
  problems.length
    ? `FAILED\n${problems.join('\n')}`
    : 'PASSED: every client received every ball, in order, within 1 second.',
);
process.exit(problems.length ? 1 : 0);
