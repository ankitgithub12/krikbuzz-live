import { Link } from 'react-router';
import { Card, CardTitle } from '@/components/Card';
import { CommentaryFeed, useBallFilter } from '@/components/CommentaryFeed';
import { LeaderboardCard } from '@/components/LeaderboardCard';
import { MatchTicker } from '@/components/MatchTicker';
import { PredictCard } from '@/components/PredictCard';
import { RecentBalls } from '@/components/RecentBalls';
import { ScoreHeader } from '@/components/ScoreHeader';
import { WinProbability } from '@/components/WinProbability';
import { DEMO_MATCH_ID } from '@/lib/utils';

export function HomePage() {
  const [match, filters] = useBallFilter();
  return (
    <div className="flex flex-col gap-gutter-lg">
      <MatchTicker />
      <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-gutter-lg lg:col-span-8">
          <ScoreHeader />
          <RecentBalls />
          <Card aria-label="Ball by ball">
            <header className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-md">
                <CardTitle>Ball by ball</CardTitle>
                {filters}
              </div>
              <Link to={`/matches/${DEMO_MATCH_ID}`} className="rounded-md px-gutter-sm py-gutter-xs text-label-lg text-light-primary hover:bg-light-surface-variant">Open match centre</Link>
            </header>
            <CommentaryFeed matchId={DEMO_MATCH_ID} limit={8} match={match} />
          </Card>
        </div>
        <aside className="flex min-w-0 flex-col gap-gutter-lg lg:sticky lg:top-24 lg:col-span-4">
          <PredictCard matchId={DEMO_MATCH_ID} />
          <LeaderboardCard matchId={DEMO_MATCH_ID} />
          <WinProbability />
        </aside>
      </div>
    </div>
  );
}
