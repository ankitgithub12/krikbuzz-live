import { Trophy } from 'lucide-react';
import { EmptyState, QueryState } from '@/components/States';
import { useLeaderboard } from '@/hooks/queries';
import { cn, plural } from '@/lib/utils';
import { useAuth } from '@/stores/auth';

export function Leaderboard({ matchId, limit }) {
  const query = useLeaderboard(matchId);
  const userId = useAuth((s) => s.user?.id);
  return (
    <QueryState query={query}>
      {({ leaderboard, me }) => {
        if (leaderboard.length === 0) {
          return <EmptyState icon={Trophy} title="No points yet">The first fan to have a prediction scored takes the lead.</EmptyState>;
        }
        const rows = leaderboard.slice(0, limit);
        const hidden = me && !rows.some((r) => r.userId === userId);
        return (
          <>
            <table className="w-full text-sm">
              <thead className="sr-only">
                <tr><th scope="col">Rank</th><th scope="col">Fan</th><th scope="col">Predictions scored</th><th scope="col">Points</th></tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {rows.map((row) => (
                  <tr key={row.userId} className={cn(row.userId === userId && 'bg-pitch/8')}>
                    <td className="score min-w-14 py-3 pr-3 pl-4 text-base text-muted sm:pl-5">{row.rank}</td>
                    <td className="w-full max-w-0 truncate py-3 font-semibold">{row.name}{row.userId === userId && <span className="font-normal text-pitch"> (you)</span>}</td>
                    {!limit && <td className="hidden py-3 pr-6 text-right whitespace-nowrap text-muted sm:table-cell">{plural(row.exact, 'exact pick')} from {row.predictions}</td>}
                    <td className="py-3 pr-4 text-right whitespace-nowrap sm:pr-5"><span className="score text-base">{row.points}</span> <span className="text-muted">pts</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {hidden && <p className="border-t border-line px-5 py-3 text-sm">You are ranked <b>{me.rank}</b> with {plural(me.points, 'point')}.</p>}
          </>
        );
      }}
    </QueryState>
  );
}
