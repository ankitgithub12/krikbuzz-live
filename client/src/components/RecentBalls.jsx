import { BallChip } from '@/components/BallChip';
import { Card, CardTitle } from '@/components/Card';
import { useMatch } from '@/stores/match';

export function RecentBalls() {
  const balls = useMatch((s) => s.snapshot?.recentBalls);
  if (!balls?.length) return null;
  const overs = [...Map.groupBy(balls, (ball) => ball.over)].reverse();
  return (
    <Card aria-label="Recent balls" className="animate-enter">
      <CardTitle>Recent balls</CardTitle>
      <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
        {overs.map(([over, list]) => (
          <div key={over} className="flex items-center justify-between gap-gutter-md rounded-md bg-light-surface-container-low p-gutter-md">
            <span className="text-label-md whitespace-nowrap text-light-on-surface-variant tabular-nums">Over {over}</span>
            <div className="flex flex-wrap items-center justify-end gap-gutter-xs">
              {list.map((ball) => <BallChip key={ball.seq} ball={ball} className="size-8" />)}
            </div>
          </div>
        ))}
      </div>
      <p className="flex items-center gap-gutter-sm pt-gutter-xs text-body-sm text-light-on-surface-variant">
        <span aria-hidden="true" className="inline-block size-4 shrink-0 rounded-full border-2 border-dashed border-light-tertiary" />
        Dashed balls are wides and no-balls. They don't count towards the over.
      </p>
    </Card>
  );
}
