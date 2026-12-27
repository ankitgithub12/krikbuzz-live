import { z } from 'zod';
import { buildFacts, isNumericallyGrounded } from '../domain/grounding.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { publish } from '../realtime/bus.js';
import { generateJson, withBackup } from './gemini.js';
import { loadGame } from './matches.js';

const SYSTEM = `You write the innings summary for a cricket match, using only the FACTS JSON.
- currentInnings is the innings to summarise. previousInnings, if present, is the one it chased.
- Use names and numbers exactly as they appear in FACTS. Do not calculate, estimate or round new numbers.
- Never invent shots, conditions, crowds, records or anything else that is not in FACTS.
- summary: two or three lively sentences, at most 70 words. If result is present, say how the match ended.
- highlights: exactly 3 different moments or performances of this innings, at most 15 words each.`;

const HIGHLIGHTS = 3;
const schema = {
  type: 'object',
  properties: { summary: { type: 'string' }, highlights: { type: 'array', items: { type: 'string' } } },
  required: ['summary', 'highlights'],
};
const output = z.object({
  summary: z.string().trim().min(20).max(600),
  highlights: z.array(z.string().trim().min(3).max(160)).length(HIGHLIGHTS),
});

/** One finished innings, with the one before it in the same game when it was a chase. */
async function loadInnings(matchId, number) {
  const { innings, result } = await loadGame(matchId, number);
  const sheets = innings.map(({ number: n, batting, bowling, board }) => ({
    number: n,
    battingTeam: batting.name,
    bowlingTeam: bowling.name,
    board,
  }));
  return { sheet: sheets.at(-1), facts: buildFacts({ innings: sheets, result }), result };
}

/** Written by the backend from the scorecard, for when there is no usable model reply. */
function plainSummary({ sheet, result }) {
  const { battingTeam, board } = sheet;
  const batter = [...board.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const bowler = [...board.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const lines = [`${battingTeam} finished on ${board.runs}/${board.wickets} after ${board.overs} overs.`];
  if (batter?.runs > 0) lines.push(`${batter.name} top-scored with ${batter.runs} from ${batter.balls} balls.`);
  if (bowler?.wickets > 0) lines.push(`${bowler.name} took ${bowler.wickets} for ${bowler.runs}.`);
  if (result) lines.push(`${result.replace(/\.$/, '')}.`);
  return lines.join(' ');
}

/** Three facts straight from the scorecard. */
function plainHighlights({ sheet: { board } }) {
  const batter = [...board.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const bowler = [...board.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const over = [...board.overSummaries].sort((a, b) => b.runs - a.runs || a.over - b.over)[0];
  const fours = board.batters.reduce((sum, b) => sum + b.fours, 0);
  const sixes = board.batters.reduce((sum, b) => sum + b.sixes, 0);
  return [
    batter && `${batter.name}: ${batter.runs} from ${batter.balls} balls`,
    bowler && `${bowler.name}: ${bowler.wickets} for ${bowler.runs}`,
    over && `Biggest over: number ${over.over}, ${over.runs} runs`,
    `Boundaries: ${fours} fours, ${sixes} sixes`,
  ].filter(Boolean).slice(0, HIGHLIGHTS);
}

/** Ask the model once, when the innings ends. Nothing waits for this. */
export async function writeSummary(matchId, number) {
  const { facts } = await loadInnings(matchId, number);
  let reply;
  try {
    reply = await generateJson({
      model: withBackup(),
      system: SYSTEM,
      prompt: `FACTS:\n${JSON.stringify(facts)}`,
      schema,
      output,
    });
  } catch {
    return; // Already logged. Readers get the backend's own summary.
  }
  if (![reply.summary, ...reply.highlights].every((line) => isNumericallyGrounded(line, facts))) {
    logger.warn({ reply }, 'discarded an ungrounded innings summary');
    return;
  }
  const data = { summary: reply.summary, highlights: reply.highlights };
  await prisma.innings.updateMany({ where: { matchId, number, summary: null }, data });
  await publish(matchId, { type: 'summary', matchId, innings: number });
}

/** The last two finished innings, newest first. */
export async function listSummaries(matchId) {
  const rows = await prisma.innings.findMany({
    where: { matchId, status: 'COMPLETED' },
    orderBy: { number: 'desc' },
    take: 2,
    select: { number: true, summary: true, highlights: true },
  });
  return Promise.all(
    rows.map(async ({ number, summary, highlights }) => {
      const innings = await loadInnings(matchId, number);
      const { battingTeam, board } = innings.sheet;
      return {
        innings: number,
        game: Math.ceil(number / 2),
        ordinal: number % 2 === 1 ? 1 : 2,
        battingTeam,
        runs: board.runs,
        wickets: board.wickets,
        overs: board.overs,
        text: summary ?? plainSummary(innings),
        highlights: highlights?.length ? highlights : plainHighlights(innings),
        source: summary ? 'AI' : 'FALLBACK',
      };
    }),
  );
}
