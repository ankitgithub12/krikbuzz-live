/**
 * Deterministic side of "Ask the Match": turn scoreboards into a fact sheet,
 * answer the common questions without a model, and check that any number a
 * model writes actually appears in the facts.
 */
export const CANNOT_ANSWER = 'The stored match data cannot answer that question.';

const topBy = (list, better) => {
  if (list.length === 0) return [];
  const best = list.reduce((a, b) => (better(b, a) > 0 ? b : a));
  return list.filter((item) => better(item, best) === 0);
};

function inningsFacts({ number, battingTeam, bowlingTeam, board }) {
  const over = board.overSummaries.at(-1);
  const overDone = over && board.currentBowlerId === null;
  const lastCompleted = overDone ? over : board.overSummaries.at(-2);
  const atCrease = (id) => {
    const batter = board.batters.find((b) => b.playerId === id);
    return batter && !batter.isOut ? { name: batter.name, runs: batter.runs, balls: batter.balls } : null;
  };
  return {
    inningsOfGame: number % 2 === 1 ? 'first' : 'second',
    battingTeam,
    bowlingTeam,
    runs: board.runs,
    wickets: board.wickets,
    overs: board.overs,
    runRate: board.runRate,
    inningsComplete: board.isComplete,
    target: board.target,
    runsNeeded: board.target === null ? null : Math.max(0, board.target - board.runs),
    extras: board.extras,
    striker: board.isComplete ? null : atCrease(board.strikerId),
    nonStriker: board.isComplete ? null : atCrease(board.nonStrikerId),
    currentOrLastBowler: board.bowlers.find((b) => b.playerId === board.lastBowlerId)?.name ?? null,
    partnership: board.partnership,
    lastCompletedOver: lastCompleted
      ? { over: lastCompleted.over, runs: lastCompleted.runs, wickets: lastCompleted.wickets, bowler: lastCompleted.bowler }
      : null,
    overInProgress: over && !overDone ? { over: over.over, runs: over.runs, wickets: over.wickets } : null,
    batters: board.batters.map(({ name, runs, balls, fours, sixes, strikeRate, isOut, dismissal }) => ({
      name, runs, balls, fours, sixes, strikeRate, isOut, dismissal,
    })),
    bowlers: board.bowlers.map(({ name, overs, runs, wickets, maidens, economy }) => ({
      name, overs, runs, wickets, maidens, economy,
    })),
    fallOfWickets: board.fallOfWickets.map(({ wicket, runs, overs, name }) => ({
      wicket, runs, overs, name,
    })),
  };
}

/** @param {{number:number,battingTeam:string,bowlingTeam:string,board:object}[]} innings current game, oldest first */
export function buildFacts({ innings, result = null }) {
  const sheets = innings.map(inningsFacts);
  const batters = sheets.flatMap((s) => s.batters.map((b) => ({ ...b, team: s.battingTeam })));
  const bowlers = sheets.flatMap((s) => s.bowlers.map((b) => ({ ...b, team: s.bowlingTeam })));
  const scorers = batters.filter((b) => b.balls > 0 || b.runs > 0);
  const wicketTakers = bowlers.filter((b) => b.wickets > 0);
  return {
    currentInnings: sheets.at(-1) ?? null,
    previousInnings: sheets.length > 1 ? sheets[0] : null,
    topScorers: topBy(scorers, (a, b) => a.runs - b.runs).map(({ name, team, runs, balls, isOut }) => ({
      name, team, runs, balls, isOut,
    })),
    leadingWicketTakers: topBy(wicketTakers, (a, b) => a.wickets - b.wickets || b.runs - a.runs).map(
      ({ name, team, wickets, runs, overs }) => ({ name, team, wickets, runs, overs }),
    ),
    boundaries: {
      fours: batters.reduce((sum, b) => sum + b.fours, 0),
      sixes: batters.reduce((sum, b) => sum + b.sixes, 0),
    },
    result,
  };
}

const s = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const list = (names) => names.join(' and ');

const INTENTS = [
  {
    match: /\b(top|highest|leading|best|most)\b.*\b(scorer|score|scored|runs|batter|batsman|batsmen)\b|\bhighest individual\b/,
    answer: ({ topScorers: top }) =>
      top.length === 0
        ? null
        : top.length === 1
          ? `${top[0].name} of ${top[0].team} has the highest score with ${s(top[0].runs, 'run')} off ${s(top[0].balls, 'ball')}${top[0].isOut ? '' : ', not out'}.`
          : `${list(top.map((t) => t.name))} share the highest score with ${s(top[0].runs, 'run')} each.`,
  },
  {
    match: /\b(most|leading|top|best)\b.*\b(wickets?|bowler|wicket.?taker)\b/,
    answer: ({ leadingWicketTakers: top }) =>
      top.length === 0
        ? 'No bowler has taken a wicket in this game yet.'
        : `${list(top.map((t) => t.name))} ${top.length === 1 ? 'leads' : 'lead'} with ${s(top[0].wickets, 'wicket')} for ${s(top[0].runs, 'run')}.`,
  },
  {
    match: /\b(last|previous)\b.*\bover\b/,
    answer: ({ currentInnings: i }) =>
      i.lastCompletedOver
        ? `Over ${i.lastCompletedOver.over}, bowled by ${i.lastCompletedOver.bowler}, produced ${s(i.lastCompletedOver.runs, 'run')} and ${s(i.lastCompletedOver.wickets, 'wicket')}.`
        : 'No over has been completed in this innings yet.',
  },
  {
    match: /\b(required|need|needs|needed|target|chas\w*)\b/,
    answer: ({ currentInnings: i }) =>
      i.target === null
        ? `${i.battingTeam} are batting first, so there is no target yet.`
        : i.runsNeeded === 0
          ? `${i.battingTeam} have reached the target of ${i.target}.`
          : `${i.battingTeam} need ${s(i.runsNeeded, 'more run')} to reach the target of ${i.target}.`,
  },
  {
    match: /\brun.?rate\b/,
    answer: ({ currentInnings: i }) => `${i.battingTeam} are scoring at ${i.runRate} runs an over after ${i.overs} overs.`,
  },
  {
    match: /\bwickets?\b.*\b(fallen|lost|down|gone|many)\b|\bhow many\b.*\b(wickets?|out)\b/,
    answer: ({ currentInnings: i }) => `${i.battingTeam} have lost ${s(i.wickets, 'wicket')} in this innings.`,
  },
  {
    match: /\bpartnership\b/,
    answer: ({ currentInnings: i }) =>
      `The current partnership is worth ${s(i.partnership.runs, 'run')} off ${s(i.partnership.balls, 'ball')}.`,
  },
  {
    match: /\bwho\b.*\bbowling\b|\bcurrent bowler\b/,
    answer: ({ currentInnings: i }) =>
      i.currentOrLastBowler ? `${i.currentOrLastBowler} is the latest bowler for ${i.bowlingTeam}.` : null,
  },
  {
    match: /\bwho\b.*\b(batting|bat|striker|strike|crease)\b/,
    answer: ({ currentInnings: i }) =>
      i.striker && i.nonStriker
        ? `${i.striker.name} is on strike with ${i.striker.runs}, and ${i.nonStriker.name} is at the other end with ${i.nonStriker.runs}.`
        : `The innings is over, so nobody from ${i.battingTeam} is batting.`,
  },
  {
    match: /\bhow many\b.*\b(sixes|six|fours?|boundaries)\b/,
    answer: ({ boundaries: b }) => `This game has had ${s(b.fours, 'four')} and ${b.sixes === 1 ? '1 six' : `${b.sixes} sixes`} off the bat.`,
  },
  {
    match: /\bextras?\b/,
    answer: ({ currentInnings: i }) => `${i.bowlingTeam} have conceded ${s(i.extras.total, 'extra')} in this innings.`,
  },
  {
    match: /\b(who won|who is winning|result)\b/,
    answer: ({ result, currentInnings: i }) =>
      result ? `${result}.` : `The game is still on. ${i.battingTeam} are ${i.runs}/${i.wickets} after ${i.overs} overs.`,
  },
  {
    match: /^(what('s| is) the )?(current |live )?(score|total)\b/,
    answer: ({ currentInnings: i }) => `${i.battingTeam} are ${i.runs}/${i.wickets} after ${i.overs} overs.`,
  },
];

/** Answer a recognised question from the facts, or say the data cannot. */
const ELSEWHERE = /\b(world cup|ipl|tournament|season|career|yesterday|tomorrow|last (match|game|year|week)|(19|20)\d\d)\b/;

export function answerFromFacts(question, facts) {
  if (!facts.currentInnings) return CANNOT_ANSWER;
  const text = question.toLowerCase().trim();
  // Only this game is stored, so a question about another time or tournament has no answer here.
  if (ELSEWHERE.test(text)) return CANNOT_ANSWER;
  const intent = INTENTS.find(({ match }) => match.test(text));
  return intent?.answer(facts) ?? CANNOT_ANSWER;
}

const NUMBER_WORDS = {
  two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7',
  eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12',
};

/** Every number in the text, digits or words. "One" is skipped: it is usually a pronoun. */
export function numbersIn(text) {
  const digits = text.match(/\d+(?:\.\d+)?/g) ?? [];
  const words = (text.toLowerCase().match(/[a-z]+/g) ?? []).flatMap((w) => NUMBER_WORDS[w] ?? []);
  return [...digits, ...words].map(Number);
}

/** True when every number in `text` is present somewhere in `facts`. */
export function isNumericallyGrounded(text, facts) {
  const known = new Set((JSON.stringify(facts).match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
  return numbersIn(text).every((n) => known.has(n));
}
