import { notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { replayInnings, formatOvers, runRate } from '../domain/cricket.js';
import { getMatchOrThrow, getTeam, loadGame } from './matches.js';

/** The demo loops for ever, so "career" means the most recent innings. */
const MAX_INNINGS = 100;
const round1 = (value) => value.toFixed(1);
const ratio = (a, b) => (b === 0 ? '-' : round1(a / b));

async function findPlayer(match, playerId) {
  const teams = await Promise.all([getTeam(match.homeTeamId), getTeam(match.awayTeamId)]);
  for (const team of teams) {
    const player = team.players.find((p) => p.id === playerId);
    if (player) return { team, player };
  }
  throw notFound('Player');
}

function battingRow(label, entries) {
  const played = entries.filter((e) => e.batting);
  const scores = played.map((e) => e.batting);
  const runs = scores.reduce((sum, b) => sum + b.runs, 0);
  const balls = scores.reduce((sum, b) => sum + b.balls, 0);
  const outs = scores.filter((b) => b.isOut).length;
  const best = scores.reduce((top, b) => (!top || b.runs > top.runs ? b : top), null);
  return [
    label,
    String(new Set(entries.map((e) => e.game)).size),
    String(played.length),
    String(runs),
    best ? `${best.runs}${best.isOut ? '' : '*'}` : '-',
    ratio(runs, outs),
    ratio(runs * 100, balls),
    `${scores.filter((b) => b.runs >= 50 && b.runs < 100).length} / ${scores.filter((b) => b.runs >= 100).length}`,
  ];
}

function bowlingRow(label, entries) {
  const played = entries.filter((e) => e.bowling);
  const spells = played.map((e) => e.bowling);
  const wickets = spells.reduce((sum, b) => sum + b.wickets, 0);
  const runs = spells.reduce((sum, b) => sum + b.runs, 0);
  const balls = spells.reduce((sum, b) => sum + b.legalBalls, 0);
  const best = spells.reduce((top, b) => (!top || b.wickets > top.wickets || (b.wickets === top.wickets && b.runs < top.runs) ? b : top), null);
  return [
    label,
    String(new Set(entries.map((e) => e.game)).size),
    String(played.length),
    String(wickets),
    best ? `${best.wickets}/${best.runs}` : '-',
    ratio(runs, wickets),
    balls === 0 ? '-' : runRate(runs, balls).toFixed(2),
    `${spells.filter((b) => b.wickets === 4).length} / ${spells.filter((b) => b.wickets >= 5).length}`,
  ];
}

const spellText = (b) => `${formatOvers(b.legalBalls)}-${b.maidens}-${b.runs}-${b.wickets}`;

/** What the player is doing in the current innings, and their figures today. */
function today({ innings }, playerId, isBowler) {
  const current = innings.at(-1);
  const none = { status: 'In match', today: 'Not involved yet' };
  if (!current) return none;
  const { board } = current;
  const live = !board.isComplete;
  const status =
    live && board.strikerId === playerId ? 'On strike'
    : live && board.nonStrikerId === playerId ? 'At crease'
    : live && board.lastBowlerId === playerId ? 'Bowling now'
    : 'In match';
  const spell = innings.flatMap((i) => i.board.bowlers).find((b) => b.playerId === playerId);
  // While batting, what they are scoring matters more than what they bowled.
  if (isBowler && spell && status !== 'On strike' && status !== 'At crease') return { status, today: `${spellText(spell)} • Econ ${spell.economy.toFixed(2)}` };
  const bat = innings.flatMap((i) => i.board.batters).find((b) => b.playerId === playerId);
  if (bat) return { status, today: `${bat.runs}${bat.isOut ? '' : '*'} (${bat.balls}) • SR ${round1(bat.strikeRate)}` };
  return { ...none, status };
}

export async function getPlayer(matchId, playerId) {
  const match = await getMatchOrThrow(matchId);
  const { team, player } = await findPlayer(match, playerId);
  const role = player.canBowl ? 'bowler' : 'batter';
  const rows = await prisma.innings.findMany({
    where: { matchId, OR: [{ battingTeamId: team.id }, { bowlingTeamId: team.id }] },
    orderBy: { number: 'desc' },
    take: MAX_INNINGS,
    include: { balls: { orderBy: { seq: 'asc' } } },
  });

  const entries = await Promise.all(
    rows.reverse().map(async (row) => {
      const [batting, bowling] = await Promise.all([getTeam(row.battingTeamId), getTeam(row.bowlingTeamId)]);
      const board = replayInnings({
        balls: row.balls,
        batting: batting.players,
        bowling: bowling.players,
        maxOvers: match.oversPerInnings,
        target: row.target,
      });
      return {
        game: Math.ceil(row.number / 2),
        first: row.number % 2 === 1,
        // The opening pair is listed before a ball is bowled, so require one.
        batting: row.balls.length ? board.batters.find((b) => b.playerId === playerId) : undefined,
        bowling: board.bowlers.find((b) => b.playerId === playerId),
      };
    }),
  );

  const isBowler = role === 'bowler';
  const toRow = isBowler ? bowlingRow : battingRow;
  const all = toRow('All games', entries);
  const form = entries
    .filter((e) => (isBowler ? e.bowling : e.batting))
    .slice(-5)
    .map((e) => (isBowler ? `${e.bowling.wickets}/${e.bowling.runs}` : `${e.batting.runs}${e.batting.isOut ? '' : '*'}`));

  return {
    id: player.id,
    name: player.name,
    team: team.name,
    role,
    roleLabel: isBowler ? 'Bowler' : player.battingOrder <= 2 ? 'Opening batter' : 'Batter',
    game: entries.at(-1)?.game ?? 1,
    ...today(await loadGame(matchId), playerId, isBowler),
    kpis: [
      { label: 'Matches', value: all[1] },
      { label: isBowler ? 'Career wickets' : 'Career runs', value: all[3] },
      { label: isBowler ? 'Bowling avg' : 'Average', value: all[5] },
      { label: isBowler ? 'Economy' : 'Strike rate', value: all[6] },
    ],
    headers: isBowler ? ['Wkts', 'BBI', 'Avg', 'Econ', '4W / 5W'] : ['Runs', 'HS', 'Avg', 'SR', '50s / 100s'],
    rows: [
      all,
      toRow('1st innings', entries.filter((e) => e.first)),
      toRow('2nd innings', entries.filter((e) => !e.first)),
    ],
    form,
  };
}

export async function getSquads(matchId) {
  const match = await getMatchOrThrow(matchId);
  const teams = await Promise.all([getTeam(match.homeTeamId), getTeam(match.awayTeamId)]);
  return {
    teams: teams.map(({ id, name, players }) => ({
      id,
      name,
      players: players.map((p) => ({ id: p.id, name: p.name, canBowl: p.canBowl })),
    })),
  };
}
