import { afterAll, beforeAll, expect, it } from 'vitest';
import { gemini } from '../setup.js';
import { startTestServer, waitFor } from './helpers.js';

let t;
beforeAll(async () => (t = await startTestServer({ oversPerInnings: 1 })));
afterAll(() => t.stop());

const summaries = async () => (await t.api.get(t.path('/summaries'))).body.summaries;
const isSummary = (request) => JSON.stringify(request).includes('innings summary');
const moments = ['Singles kept it ticking.', 'No wicket fell.', 'A steady 6 all told.'];
const answer = (summary, highlights = moments) => (request) =>
  isSummary(request) ? { json: { summary, highlights } } : { status: 503 };
const innings = (outcome) => t.bowlMany(Array(6).fill(outcome));

it('has nothing to say until an innings ends', async () => {
  await t.bowl('ONE');
  expect(await summaries()).toEqual([]);
});

it('writes an AI summary when the innings ends, without holding up the last ball', async () => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  gemini.reply = async (request) => {
    if (!isSummary(request)) return { status: 503 };
    await held;
    return { json: { summary: 'A tidy effort that closed on 6 without loss.', highlights: moments } };
  };
  await t.bowlMany(Array(5).fill('ONE'));
  // The model has not answered yet: the backend's own line stands in.
  expect(await summaries()).toMatchObject([{ innings: 1, ordinal: 1, runs: 6, wickets: 0, source: 'FALLBACK' }]);
  expect((await summaries())[0].text).toContain('6/0');
  expect((await summaries())[0].highlights).toHaveLength(3);
  release();
  await waitFor(async () => (await summaries())[0].source === 'AI');
  expect((await summaries())[0]).toMatchObject({ text: 'A tidy effort that closed on 6 without loss.', highlights: moments });
});

it('rejects a reply with a highlight that is not on the scorecard', async () => {
  const before = gemini.requests.length;
  gemini.reply = answer('A chase that never really got going at all.', ['They smashed 250.', 'Two.', 'Three.']);
  await innings('DOT');
  await waitFor(() => gemini.requests.slice(before).some(isSummary));
  await new Promise((resolve) => setTimeout(resolve, 300));
  const [latest, earlier] = await summaries();
  expect(latest).toMatchObject({ innings: 2, ordinal: 2, source: 'FALLBACK' });
  expect(JSON.stringify(latest)).not.toContain('250');
  expect(latest.highlights).toHaveLength(3);
  expect(latest.text).toContain('won by');
  expect(earlier).toMatchObject({ innings: 1, source: 'AI' });
});
