import { BallChip } from '@/components/BallChip';
import { useMatch } from '@/stores/match';

export function RecentBalls() {
  const balls = useMatch((s) => s.snapshot?.recentBalls);
  if (!balls?.length) return null;
  const overs = Map.groupBy(balls, (ball) => ball.over);
  return (
    <section aria-labelledby="recent-title" className="panel p-4 sm:p-5">
      <h2 id="recent-title" className="font-semibold">Recent balls</h2>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-3">
        {[...overs].reverse().map(([over, list]) => (
          <div key={over}>
            <p className="mb-1.5 text-xs text-muted">Over {over}</p>
            <div className="flex flex-wrap gap-1">
              {list.map((ball) => <BallChip key={ball.seq} ball={ball} className="size-8 text-xs" />)}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 flex items-center gap-2 text-xs text-muted">
        <span aria-hidden="true" className="size-4 rounded-full border-2 border-dashed border-extra" />
        Dashed balls are wides and no-balls. They don't count towards the over.
      </p>
    </section>
  );
}
