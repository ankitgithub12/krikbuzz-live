/*
 * Two jobs: keep the scorecard readable without a connection, and show match alerts.
 */
const CACHE = 'krikbuzz-v1';

/** Public match data only. Anything that depends on who is asking is never stored. */
const OFFLINE_API = /^\/api\/matches(\/[\w-]+(\/(scorecard|squads|summaries|commentary|balls))?)?$/;
const PRECACHE = ['/icon.svg', '/api/matches', '/api/matches/demo', '/api/matches/demo/scorecard', '/api/matches/demo/squads'];

const save = async (request, response) => {
  if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
};
const stored = async (request) => (await caches.open(CACHE)).match(request);

/** The newest copy when there is a connection, the last one seen when there is not. */
async function networkFirst(request, fallback = request) {
  try {
    return await save(fallback, await fetch(request));
  } catch (error) {
    const copy = await stored(fallback);
    if (copy) return copy;
    throw error;
  }
}

/** Built files have a hash in their name, so a stored copy is never out of date. */
const cacheFirst = async (request) => (await stored(request)) ?? save(request, await fetch(request));

async function precache() {
  const page = await fetch('/');
  const html = await page.clone().text();
  await save('/', page);
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
  // One missing file must not stop the rest being saved.
  await Promise.allSettled([...PRECACHE, ...assets].map(async (path) => save(path, await fetch(path))));
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((name) => name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Every page of the app is the same document.
  if (request.mode === 'navigate') event.respondWith(networkFirst(request, '/'));
  else if (url.pathname.startsWith('/assets/')) event.respondWith(cacheFirst(request));
  else if (url.pathname === '/icon.svg' || OFFLINE_API.test(url.pathname)) event.respondWith(networkFirst(request));
});

/* Alerts carry no data, so ask the server what to say. */
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    const subscription = await self.registration.pushManager.getSubscription();
    let notification = null;
    if (subscription) {
      const res = await fetch('/api/push/latest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      }).catch(() => null);
      notification = res?.ok ? (await res.json()).notification : null;
    }
    const { title = 'Krikbuzz Live', body = 'There is news from the match.', url = '/' } = notification ?? {};
    await self.registration.showNotification(title, { body, data: { url }, icon: '/icon.svg' });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data?.url ?? '/'));
});
