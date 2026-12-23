import { BallChip } from '@/components/BallChip';
import { plural } from '@/lib/utils';

/**
 * The over in progress. Six slots for the six legal balls; wides and no-balls
 * squeeze in between without using up a slot, exactly as they do in the game.
 */
export function OverTray({ over }) {
  if (!over) return null;
  const legal = over.balls.filter((b) => b.isLegal).length;
  const newest = over.balls.at(-1)?.seq;
  return (
    <section aria-label={`Over ${over.over}`} className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <ol className="flex flex-wrap items-center gap-1.5 rounded-3xl border border-line/70 bg-night/60 p-2 sm:gap-2 sm:rounded-full">
        {over.balls.map((ball) => (
          <li key={ball.seq}>
            <BallChip ball={ball} animate={ball.seq === newest} className={ball.isLegal ? 'size-8 sm:size-10' : 'size-7 text-xs sm:mx-0.5 sm:size-8'} />
          </li>
        ))}
        {Array.from({ length: Math.max(0, 6 - legal) }, (_, i) => (
          <li key={`empty-${i}`} aria-hidden="true" className="size-8 rounded-full border border-line/80 sm:size-10" />
        ))}
      </ol>
      <p className="text-sm text-muted">
        Over {over.over}: <span className="font-semibold text-ink">{plural(over.runs, 'run')}</span>
        {over.wickets > 0 && <span className="font-semibold text-wicket">, {plural(over.wickets, 'wicket')}</span>}
        <span className="block">{over.bowler} bowling</span>
      </p>
    </section>
  );
}
