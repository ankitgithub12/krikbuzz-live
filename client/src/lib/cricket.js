/** How a delivery is written on a scorecard. Display only: scores come from the server. */
export function ballLabel({ runs, extras, extraType, isWicket }) {
  if (isWicket) return 'W';
  if (extraType === 'WIDE') return extras > 1 ? `${extras}wd` : 'wd';
  if (extraType === 'NO_BALL') return runs ? `${runs}nb` : 'nb';
  if (extraType === 'BYE') return `${extras}b`;
  if (extraType === 'LEG_BYE') return `${extras}lb`;
  return String(runs);
}

const EXTRA_NAMES = { WIDE: 'wide', NO_BALL: 'no-ball', BYE: 'bye', LEG_BYE: 'leg bye' };

export function describeBall({ runs, extras, extraType, isWicket }) {
  if (isWicket) return 'Wicket';
  if (extraType) return `${EXTRA_NAMES[extraType]}, ${runs + extras} total`;
  return runs === 0 ? 'Dot ball' : `${runs} ${runs === 1 ? 'run' : 'runs'}`;
}

export const oversLabel = (over, ball) => `${over - 1}.${ball}`;
