import { afterAll, beforeAll, expect, it } from 'vitest';
import { prisma } from '../../src/lib/prisma.js';
import { outbox } from '../setup.js';
import { startTestServer, waitFor } from './helpers.js';

let t;
let asha;
beforeAll(async () => {
  t = await startTestServer();
  asha = await t.user({ name: 'Asha' });
});
afterAll(() => t.stop());

const endpoint = (name) => `${process.env.STUB_URL}/push/${t.matchId}-${name}`;
const stored = (name, data) => prisma.pushSubscription.create({ data: { endpoint: endpoint(name), userId: asha.id, ...data } });
const latest = async (name) => (await t.api.post('/api/push/latest').send({ endpoint: endpoint(name) })).body.notification;

it('only accepts subscriptions from real browser push services', async () => {
  const subscribe = (url) => t.api.post('/api/push/subscribe').set(asha.auth).send({ endpoint: url, reminders: false, wickets: false });
  expect((await subscribe('http://127.0.0.1:6379/')).status).toBe(400);
  expect((await subscribe('https://fcm.googleapis.com.evil.test/x')).status).toBe(400);
  expect((await subscribe(`https://fcm.googleapis.com/fcm/send/${t.matchId}`)).status).toBe(201);
  expect((await t.api.post('/api/push/subscribe').send({ endpoint: 'https://fcm.googleapis.com/x' })).status).toBe(401);
  expect((await t.api.get('/api/push/key')).body.publicKey).toBe(process.env.VAPID_PUBLIC_KEY);
  await prisma.pushSubscription.deleteMany({ where: { userId: asha.id } });
});

it('wakes subscribers for a wicket, signed for the push service', async () => {
  await stored('wickets', { reminders: false, wickets: true });
  await stored('quiet', { reminders: false, wickets: false });
  await t.bowl('WICKET');
  await waitFor(async () => (await latest('wickets'))?.title.startsWith('Wicket'));
  // The message is saved before the request goes out, so wait for the request too.
  await waitFor(() => outbox.pushes.some((p) => p.url.endsWith(`${t.matchId}-wickets`)));
  const sent = outbox.pushes.filter((p) => p.url.includes(t.matchId));
  // Test files share a database, so a wicket in another file may wake this browser again.
  expect([...new Set(sent.map((p) => p.url.split('-').at(-1)))]).toEqual(['wickets']);
  expect(sent[0].headers.authorization).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
  expect(await latest('quiet')).toBeNull();
});

it('reminds at the end of an over and forgets browsers that are gone', async () => {
  await stored('reminders', { reminders: true, wickets: false });
  await stored('gone', { reminders: true, wickets: false });
  await t.bowlMany(Array(5).fill('DOT'));
  // Any over number: another file's match may be the last to have written.
  await waitFor(async () => /^Over \d+:/.test((await latest('reminders'))?.body));
  await waitFor(async () => !(await prisma.pushSubscription.findUnique({ where: { endpoint: endpoint('gone') } })));
});
