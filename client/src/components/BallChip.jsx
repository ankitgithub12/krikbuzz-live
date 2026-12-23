import { ballLabel, describeBall, oversLabel } from '@/lib/cricket';
import { cn } from '@/lib/utils';

const tone = ({ isWicket, isLegal, runs, extraType }) => {
  if (isWicket) return 'bg-wicket text-night';
  if (!isLegal) return 'border-2 border-dashed border-extra text-extra';
  if (extraType) return 'bg-extra/20 text-extra';
  if (runs === 6) return 'bg-pitch text-night';
  if (runs === 4) return 'bg-boundary text-night';
  return runs === 0 ? 'bg-raised text-muted' : 'bg-line text-ink';
};

/** One delivery. Illegal balls are dashed outlines, so they never look like one of the six. */
export function BallChip({ ball, className, animate = false }) {
  return (
    <span
      role="img"
      aria-label={`${oversLabel(ball.over, ball.ball)}: ${describeBall(ball)}`}
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums',
        tone(ball),
        animate && 'animate-land',
        className,
      )}
    >
      {ballLabel(ball)}
    </span>
  );
}
