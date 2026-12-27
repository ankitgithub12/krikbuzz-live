import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CANNOT_ANSWER } from '../../src/domain/grounding.js';
import { closeCommentaryQueue, createCommentary, startCommentaryWorker } from '../../src/services/commentary.js';
import { resetBreakers } from '../../src/services/gemini.js';
import { gemini } from '../setup.js';
import { startTestServer, waitFor } from './helpers.js';

let t;
let fan;
beforeAll(async () => {
  t = await startTestServer();
  fan = await t.user();
});
afterAll(() => t.stop());
beforeEach(() => {
  resetBreakers();
  gemini.requests.length = 0;
});

const ask = (question, as = fan) => t.api.post(t.path('/ask')).set(as.auth).send({ question });

describe('Ask the Match', () => {
  it('says so when nothing has been bowled', async () => {
    expect((await ask('Who is the top scorer?')).body).toEqual({ answer: CANNOT_ANSWER });
  });

  it('gives Gemini verified facts and returns its wording', async () => {
    await t.bowlMany(['SIX', 'FOUR', 'WICKET']);
    gemini.reply = ({ prompt }) => {
      const facts = JSON.parse(prompt.match(/^FACTS:\n(.*)$/m)[1]);
      const [top] = facts.topScorers;
      return { json: { answerable: true, answer: `${top.name} leads with ${top.runs}!` } };
    };
    const { body } = await ask('Who is the top scorer?');
    expect(body).toEqual({ answer: expect.stringMatching(/leads with 10!$/) });
  });

  it('discards an answer containing invented numbers', async () => {
    gemini.reply = () => ({ json: { answerable: true, answer: 'Virat Kohli has 183 runs.' } });
    const { body } = await ask('Who is the top scorer?');
    expect(body.answer).toMatch(/10 runs/);
    expect(body.answer).not.toMatch(/183|Kohli/);
  });

  it('asks the backup model when the main one fails', async () => {
    gemini.reply = ({ model }) =>
      model === 'test-main' ? { status: 503 } : { json: { answerable: true, answer: 'Answered by the backup.' } };
    expect((await ask('Who has bowled best?')).body).toEqual({ answer: 'Answered by the backup.' });
  });

  it('keeps a refusal from the model, even when the words match a common question', async () => {
    gemini.reply = () => ({ json: { answerable: false, answer: '' } });
    // Their own fan, so the shared one is not pushed over the question limit.
    expect((await ask('Who won the toss yesterday?', await t.user())).body).toEqual({ answer: CANNOT_ANSWER });
  });

  it('does not mistake another tournament for this match when no model is reachable', async () => {
    gemini.reply = () => ({ status: 500 });
    const curious = await t.user();
    for (const question of ['Who won the 2011 World Cup?', 'What was the result last season?', 'Who won yesterday?']) {
      expect((await ask(question, curious)).body.answer, question).toBe(CANNOT_ANSWER);
    }
    expect((await ask('Who is winning?', curious)).body.answer).toMatch(/still on/);
  });

  it('answers without Gemini, and admits what it does not know', async () => {
    gemini.reply = () => ({ status: 500 });
    expect((await ask('How many wickets have fallen?')).body.answer).toMatch(/1 wicket/);
    expect((await ask('Who won the 1983 World Cup?')).body.answer).not.toMatch(/1983/);
    expect((await ask('What will the weather be?')).body.answer).toBe(CANNOT_ANSWER);
  });

  it('requires login and limits questions', async () => {
    expect((await t.api.post(t.path('/ask')).send({ question: 'Who?' })).status).toBe(401);
    const eager = await t.user();
    const responses = await Promise.all(Array.from({ length: 12 }, () => ask('What is the score?', eager)));
    expect(responses.filter((r) => r.status === 429)).toHaveLength(2);
  });
});

describe('commentary', () => {
  const lineFor = async (seq) =>
    (await t.api.get(t.path('/commentary'))).body.balls.find((b) => b.seq === seq)?.commentary;

  it('is written in the background and never holds up the ball', async () => {
    // The reply is held back until released, so the ball cannot be waiting for it.
    let release;
    const held = new Promise((resolve) => (release = resolve));
    gemini.reply = async () => {
      await held;
      return { json: { line: 'Smashed away for a boundary!' } };
    };
    const worker = startCommentaryWorker();
    const { seq } = await t.bowl('FOUR');
    expect(await lineFor(seq)).toBeNull();
    release();
    const line = await waitFor(() => lineFor(seq));
    expect(line).toEqual({ text: 'Smashed away for a boundary!', source: 'AI' });
    await worker.close();
    await closeCommentaryQueue();
  });

  it('falls back when Gemini fails or invents numbers', async () => {
    for (const reply of [() => ({ status: 429 }), () => ({ json: { line: 'He moves to 99 with that shot!' } })]) {
      resetBreakers();
      gemini.reply = reply;
      const { seq } = await t.bowl('ONE');
      await createCommentary(t.matchId, seq);
      expect(await lineFor(seq)).toMatchObject({ source: 'FALLBACK' });
    }
  });
});
