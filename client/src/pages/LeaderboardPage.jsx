import { Leaderboard } from '@/components/Leaderboard';
import { DEMO_MATCH_ID } from '@/lib/utils';

export const LeaderboardPage = () => (
  <div className="mx-auto max-w-3xl space-y-5">
    <div>
      <h1 className="text-2xl font-bold">Leaderboard</h1>
      <p className="mt-1 text-muted">Total prediction points. Updates at the end of every over.</p>
    </div>
    <section aria-label="Rankings" className="panel overflow-hidden"><Leaderboard matchId={DEMO_MATCH_ID} /></section>
  </div>
);
