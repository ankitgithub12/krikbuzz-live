import { ballLabel, describeBall, oversLabel } from '@/lib/cricket';
import { cn } from '@/lib/utils';

const tone = ({ isWicket, isLegal, runs }) => {
  if (isWicket) return 'bg-light-error text-light-on-primary';
  if (!isLegal) return 'border-2 border-dashed border-light-tertiary text-light-tertiary';
  if (runs === 6) return 'bg-light-primary text-light-on-primary';
  if (runs === 4) return 'bg-light-secondary text-light-on-secondary';
  return 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface';
};

/** One delivery. Illegal balls are dashed outlines, so they never look like one of the six. */
export function BallChip({ ball, className, animate = false }) {
  return (
    <span
      role="img"
      aria-label={`${oversLabel(ball.over, ball.ball)}: ${describeBall(ball)}`}
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full font-mono text-mono-sm tabular-nums',
        tone(ball),
        animate && 'animate-land',
        className,
      )}
    >
      {ballLabel(ball)}
    </span>
  );
}
