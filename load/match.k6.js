/**
 * k6 load test: 50 plain WebSocket clients plus REST traffic.
 *
 *   docker run --rm -i -e BASE_URL=http://host.docker.internal:4000 grafana/k6:0.54.0 run - < load/match.k6.js
 */
import { check, sleep } from 'k6';
import http from 'k6/http';
import { Counter, Rate, Trend } from 'k6/metrics';
import ws from 'k6/ws';

const BASE = __ENV.BASE_URL || 'http://127.0.0.1:4000';
const MATCH = __ENV.MATCH_ID || 'demo';
const SECONDS = Number(__ENV.SECONDS || 40);

const latency = new Trend('ball_latency', true);
const onTime = new Rate('balls_within_1s');
const outOfOrder = new Counter('balls_missed_or_out_of_order');
const received = new Counter('balls_received');

export const options = {
  scenarios: {
    fans: { executor: 'per-vu-iterations', vus: 50, iterations: 1, maxDuration: `${SECONDS + 20}s`, exec: 'watch' },
    api: { executor: 'constant-vus', vus: 5, duration: `${SECONDS}s`, exec: 'browse' },
  },
  thresholds: {
    balls_within_1s: ['rate==1'],
    balls_missed_or_out_of_order: ['count==0'],
    balls_received: [`count>=${Math.floor(SECONDS / 3) * 50}`],
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    checks: ['rate==1'],
  },
};

export function watch() {
  // Start a few balls back so replay is part of the test.
  const since = Math.max(0, http.get(`${BASE}/api/matches/${MATCH}`).json('match.lastSeq') - 3);
  let last = since;
  let live = false;
  const url = `${BASE.replace('http', 'ws')}/ws?matchId=${MATCH}&since=${since}`;
  const res = ws.connect(url, (socket) => {
    socket.on('message', (raw) => {
      const event = JSON.parse(raw);
      if (event.type === 'ready') live = true;
      if (event.type !== 'ball') return;
      outOfOrder.add(event.seq === last + 1 ? 0 : 1);
      last = event.seq;
      received.add(1);
      if (live) {
        const ms = Date.now() - Date.parse(event.timestamp);
        latency.add(ms);
        onTime.add(ms < 1000);
      }
    });
    socket.setTimeout(() => socket.close(), SECONDS * 1000);
  });
  check(res, { 'websocket upgraded': (r) => r && r.status === 101 });
}

export function browse() {
  for (const path of ['', '/scorecard', '/leaderboard', '/commentary', '/balls?limit=20']) {
    check(http.get(`${BASE}/api/matches/${MATCH}${path}`), { 'status is 200': (r) => r.status === 200 });
  }
  sleep(1);
}
