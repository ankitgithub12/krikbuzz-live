/** Fan titles by all-time prediction points, highest first. Display only. */
export const TIERS = [
  { min: 300, name: 'Grandmaster', dot: 'bg-light-primary', text: 'text-light-primary' },
  { min: 150, name: 'Century Club', dot: 'bg-light-secondary', text: 'text-light-secondary' },
  { min: 50, name: 'Powerplay Pro', dot: 'bg-light-tertiary', text: 'text-light-tertiary' },
  { min: 0, name: 'Rookie', dot: 'bg-light-outline', text: 'text-light-on-surface-variant' },
];

export const tierFor = (points = 0) => TIERS.find((t) => points >= t.min) ?? TIERS.at(-1);

/** A game is one pair of innings. */
export const gameOf = (innings) => Math.ceil(innings / 2);

export const percent = (part, whole) => (whole ? `${Math.round((part * 100) / whole)}%` : '-');

/** How a scored (or unscored) prediction is shown. */
export function outcomeChip(prediction) {
  if (!prediction) return { text: '-', tone: 'bg-light-surface-container text-light-on-surface-variant' };
  if (prediction.status === 'VOID') return { text: 'Void', tone: 'bg-light-surface-container text-light-on-surface-variant' };
  if (prediction.status !== 'SCORED') return { text: 'Waiting', tone: 'bg-light-surface-container text-light-on-surface' };
  const total = prediction.points + (prediction.bonus ?? 0);
  const tone = prediction.points === 10 ? 'bg-light-surface-variant text-light-primary'
    : prediction.points ? 'bg-light-secondary-container/40 text-light-on-secondary-container'
      : 'bg-light-surface-container text-light-on-surface-variant';
  return { text: `${total ? '+' : ''}${total} pts`, tone };
}
