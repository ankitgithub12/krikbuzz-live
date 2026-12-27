import { BallChip } from '@/components/BallChip';

/** The over in progress: what has been bowled, then a dashed slot for each legal ball left. */
export function OverDots({ over, size = 'size-9' }) {
  const balls = over?.balls ?? [];
  const left = Math.max(0, 6 - balls.filter((b) => b.isLegal).length);
  return (
    <ol aria-label={over ? `Over ${over.over}` : 'Current over'} className="flex flex-wrap items-center gap-gutter-sm">
      {balls.map((ball, i) => (
        <li key={ball.seq}>
          <BallChip ball={ball} animate={i === balls.length - 1} className={`${size} ${i === balls.length - 1 ? 'ring-2 ring-light-primary/20' : ''}`} />
        </li>
      ))}
      {Array.from({ length: left }, (_, i) => (
        <li key={i} aria-hidden="true" className={`${size} rounded-full border border-dashed border-light-outline-variant bg-light-surface-container-low`} />
      ))}
    </ol>
  );
}
