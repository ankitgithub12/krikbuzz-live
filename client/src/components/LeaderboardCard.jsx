import { Link } from 'react-router';
import { Card, CardTitle } from '@/components/Card';
import { QueryState } from '@/components/States';
import { useLeaderboard } from '@/hooks/queries';
import { cn } from '@/lib/utils';
import { useAuth } from '@/stores/auth';

const RANK = ['bg-light-primary text-light-on-primary shadow-sm', 'bg-light-secondary text-light-on-secondary', 'bg-light-tertiary text-light-on-tertiary'];

export function LeaderboardCard({ matchId, limit = 4 }) {
  const query = useLeaderboard(matchId);
  const userId = useAuth((s) => s.user?.id);
  return (
    <Card aria-label="Leaderboard" className="animate-enter">
      <header className="flex items-center justify-between gap-gutter-sm">
        <CardTitle>Leaderboard</CardTitle>
        <Link to="/leaderboard" className="rounded-md px-gutter-sm py-gutter-xs text-label-lg text-light-primary hover:bg-light-surface-variant">See all</Link>
      </header>
      <QueryState query={query} rows={3}>
        {({ leaderboard }) => leaderboard.length === 0 ? (
          <p className="text-body-md text-light-on-surface-variant">No points yet. The first scored prediction takes the lead.</p>
        ) : (
          <ol className="flex flex-col gap-gutter-sm">
            {leaderboard.slice(0, limit).map((row, i) => (
              <li key={row.userId} className={cn('flex items-center justify-between gap-gutter-md rounded-md px-gutter-md py-gutter-sm',
                i === 0 ? 'border border-light-primary/25 bg-gradient-to-r from-light-surface-variant/75 to-light-surface-container-low' : 'bg-light-surface-container-low')}>
                <div className="flex min-w-0 items-center gap-gutter-md">
                  <span className={cn('inline-flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-mono-sm tabular-nums', RANK[i] ?? 'border border-light-outline-variant bg-light-surface-container text-light-on-surface-variant')}>{row.rank}</span>
                  <span className={cn('truncate', i === 0 ? 'font-title text-title-md' : 'text-body-md')}>{row.name}{row.userId === userId && ' (you)'}</span>
                </div>
                <div className="flex items-baseline gap-gutter-xs tabular-nums">
                  <span className={cn('font-headline text-title-md', i === 0 && 'text-light-primary')}>{row.points}</span>
                  <span className="text-body-sm text-light-on-surface-variant">pts</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </QueryState>
    </Card>
  );
}
