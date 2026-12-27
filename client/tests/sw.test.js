// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const ORIGIN = 'https://app.test';

/** Run the service worker against an in-memory cache and a network that can be cut. */
function worker() {
  const stored = new Map();
  const net = { online: true };
  const handlers = {};
  const keyOf = (request) => new URL(request.url ?? request, ORIGIN).href;
  const cache = {
    put: async (request, response) => void stored.set(keyOf(request), response),
    match: async (request) => stored.get(keyOf(request))?.clone(),
  };
  const fetch = async (request) => {
    if (!net.online) throw new TypeError('offline');
    const { pathname } = new URL(keyOf(request));
    if (pathname === '/') return new Response('<script src="/assets/app.js"></script><link href="/assets/app.css">');
    return new Response(`fresh ${pathname}`);
  };
  const self = { addEventListener: (type, handler) => (handlers[type] = handler), location: { origin: ORIGIN }, skipWaiting() {}, clients: { claim() {} } };
  const caches = { open: async () => cache, keys: async () => [], delete: async () => true };
  new Function('self', 'caches', 'fetch', readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'))(self, caches, fetch);

  const lifecycle = async (type) => {
    let work;
    handlers[type]({ waitUntil: (promise) => (work = promise) });
    await work;
  };
  /** The response the page would get, or null if the worker leaves the request alone. */
  const request = async (path, { method = 'GET', mode = 'cors' } = {}) => {
    let answer = null;
    handlers.fetch({ request: { url: ORIGIN + path, method, mode }, respondWith: (p) => (answer = p), waitUntil() {} });
    return answer && (await answer).text();
  };
  return { net, lifecycle, request };
}

it('can show the scorecard offline straight after it is installed', async () => {
  const sw = worker();
  await sw.lifecycle('install');
  sw.net.online = false;
  expect(await sw.request('/matches/demo', { mode: 'navigate' })).toContain('/assets/app.js');
  expect(await sw.request('/assets/app.js')).toBe('fresh /assets/app.js');
  expect(await sw.request('/api/matches/demo')).toBe('fresh /api/matches/demo');
  expect(await sw.request('/api/matches/demo/scorecard')).toBe('fresh /api/matches/demo/scorecard');
});

it('asks the network first, so an online fan never sees an old score', async () => {
  const sw = worker();
  await sw.lifecycle('install');
  expect(await sw.request('/api/matches/demo/scorecard')).toBe('fresh /api/matches/demo/scorecard');
});

it('never stores anything personal or anything that writes', async () => {
  const sw = worker();
  for (const path of ['/api/auth/me', '/api/matches/demo/predictions', '/api/matches/demo/leaderboard', '/api/matches/demo/chat']) {
    expect(await sw.request(path)).toBeNull();
  }
  expect(await sw.request('/api/matches/demo/scorecard', { method: 'POST' })).toBeNull();
});
