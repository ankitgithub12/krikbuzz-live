import { Link } from 'react-router';
import { CommentaryFeed } from '@/components/CommentaryFeed';
import { Leaderboard } from '@/components/Leaderboard';
import { PredictCard } from '@/components/PredictCard';
import { RecentBalls } from '@/components/RecentBalls';
import { ScoreHeader } from '@/components/ScoreHeader';
import { DEMO_MATCH_ID } from '@/lib/utils';

const PanelHeading = ({ children, to, link }) => (
  <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-2 sm:px-5">
    <h2 className="font-semibold">{children}</h2>
    <Link to={to} className="flex min-h-11 items-center text-sm font-semibold text-pitch hover:underline">{link}</Link>
  </div>
);

export function HomePage() {
  return (
    <div className="space-y-5">
      <ScoreHeader />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]">
        <section className="panel overflow-hidden max-lg:order-2">
          <PanelHeading to={`/matches/${DEMO_MATCH_ID}`} link="Open match centre">Ball by ball</PanelHeading>
          <CommentaryFeed limit={8} />
        </section>
        <div className="space-y-5">
          <PredictCard matchId={DEMO_MATCH_ID} />
          <RecentBalls />
          <section className="panel overflow-hidden">
            <PanelHeading to="/leaderboard" link="See all">Leaderboard</PanelHeading>
            <Leaderboard matchId={DEMO_MATCH_ID} limit={5} />
          </section>
        </div>
      </div>
    </div>
  );
}
