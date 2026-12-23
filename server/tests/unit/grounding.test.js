import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { fallbackCommentary } from '../../src/domain/commentary.js';
import { answerFromFacts, buildFacts, CANNOT_ANSWER, isNumericallyGrounded } from '../../src/domain/grounding.js';
import { batting, board, innings } from './helpers.js';

const balls = innings([
  { runs: 6 }, { runs: 4 }, { runs: 0 }, { runs: 1 }, { runs: 2 }, { extras: 1, extraType: 'LEG_BYE' },
  { isWicket: true, wicketType: 'BOWLED' },
]);
const facts = buildFacts({
  innings: [{ number: 1, battingTeam: 'Mumbai Mariners', bowlingTeam: 'Jaipur Falcons', board: board(balls) }],
});

describe('Ask the Match grounding', () => {
  const ask = (q) => answerFromFacts(q, facts);
  it('answers the listed questions from stored data', () => {
    assert.match(ask('Who is the top scorer?'), new RegExp(`${batting[0].name}.*11 runs off 4 balls`));
    assert.match(ask('What is the highest individual score?'), /11 runs/);
    assert.match(ask('How many wickets have fallen?'), /1 wicket /);
    assert.match(ask('What is the current run rate?'), /12 runs an over after 1\.1 overs/);
    assert.match(ask('How many runs did the last over produce?'), /Over 1,.*14 runs/);
    assert.match(ask('Who is currently batting?'), /is on strike/);
    assert.match(ask('What is the score?'), /14\/1 after 1\.1 overs/);
  });
  it('says so when the data cannot answer', () => {
    assert.equal(ask('What is the weather like?'), CANNOT_ANSWER);
    assert.equal(answerFromFacts('Who is the top scorer?', buildFacts({ innings: [] })), CANNOT_ANSWER);
  });
  it('rejects numbers that are not in the facts', () => {
    assert.equal(isNumericallyGrounded('Mumbai are 14/1 after 1.1 overs.', facts), true);
    assert.equal(isNumericallyGrounded('Mumbai are 183/1.', facts), false);
    assert.equal(isNumericallyGrounded('Seven wickets have fallen.', facts), false);
  });
});

describe('fallback commentary', () => {
  it('describes every kind of ball without leaving a placeholder', () => {
    const base = {
      seq: 1, runs: 0, extras: 0, extraType: null, isWicket: false,
      striker: { name: 'A' }, bowler: { name: 'B' }, fielder: { name: 'F' }, dismissedPlayer: { name: 'A' },
    };
    const events = [
      ...[0, 1, 2, 3, 4, 6].map((runs) => ({ runs })),
      ...['WIDE', 'NO_BALL', 'BYE', 'LEG_BYE'].map((extraType) => ({ extraType, extras: 1 })),
      ...['BOWLED', 'CAUGHT', 'LBW', 'RUN_OUT', 'STUMPED'].map((wicketType) => ({ isWicket: true, wicketType })),
    ];
    for (const event of events) {
      const line = fallbackCommentary({ ...base, ...event });
      assert.ok(line.length > 5);
      assert.doesNotMatch(line, /[{}]|undefined/);
    }
  });
});
