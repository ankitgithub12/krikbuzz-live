import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { QueryState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { useLeaderboard, usePredictions } from '@/hooks/queries';
import { api } from '@/lib/api';
import { DEMO_MATCH_ID } from '@/lib/utils';
import { useAuth } from '@/stores/auth';

const Stat = ({ label, value }) => (
  <div className="flex items-baseline justify-between gap-4 py-3"><dt className="text-muted">{label}</dt><dd className="score text-2xl">{value}</dd></div>
);

export function ProfilePage() {
  const { user, clear } = useAuth();
  const queryClient = useQueryClient();
  const predictions = usePredictions(DEMO_MATCH_ID);
  const board = useLeaderboard(DEMO_MATCH_ID);

  async function logOut() {
    // The session ends on this device even if the server cannot be reached.
    await api.post('/auth/logout').catch(() => {});
    clear();
    queryClient.removeQueries({ queryKey: ['predictions'] });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{user.name}</h1>
          <p className="truncate text-muted">{user.email}{user.role === 'ADMIN' && ', admin'}</p>
        </div>
        <Button variant="outline" onClick={logOut}>Log out</Button>
      </div>
      <section aria-labelledby="record-title" className="panel overflow-hidden">
        <h2 id="record-title" className="border-b border-line/70 px-5 py-3.5 font-semibold">Prediction record</h2>
        <QueryState query={predictions}>
          {({ summary }) => (
            <dl className="divide-y divide-line/50 px-5">
              <Stat label="Points" value={summary.points} />
              <Stat label="Rank" value={board.data?.me?.rank ?? 'Unranked'} />
              <Stat label="Predictions scored" value={summary.scored} />
              <Stat label="Exact picks" value={summary.exact} />
            </dl>
          )}
        </QueryState>
      </section>
      <Button asChild variant="outline"><Link to="/predictions">See your predictions</Link></Button>
    </div>
  );
}
