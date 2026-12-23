import { lazy, Suspense } from 'react';
import { Link, useParams } from 'react-router';
import { AdminControls } from '@/components/AdminControls';
import { AskPanel } from '@/components/AskPanel';
import { Chat } from '@/components/Chat';
import { CommentaryFeed } from '@/components/CommentaryFeed';
import { PredictCard } from '@/components/PredictCard';
import { RecentBalls } from '@/components/RecentBalls';
import { Scorecard } from '@/components/Scorecard';
import { ScoreHeader } from '@/components/ScoreHeader';
import { EmptyState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DEMO_MATCH_ID } from '@/lib/utils';

// Recharts is by far the largest dependency, so load it only when needed.
const MatchStats = lazy(() => import('@/components/MatchStats').then((m) => ({ default: m.MatchStats })));

export function MatchPage() {
  const { matchId } = useParams();
  if (matchId !== DEMO_MATCH_ID) {
    return <EmptyState title="Match not found" action={<Button asChild><Link to="/matches">See live matches</Link></Button>} />;
  }
  return (
    <div className="space-y-5">
      <ScoreHeader />
      <AdminControls matchId={matchId} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]">
        <Tabs defaultValue="commentary" className="panel min-w-0 overflow-hidden">
          <TabsList aria-label="Match details">
            <TabsTrigger value="commentary">Commentary</TabsTrigger>
            <TabsTrigger value="scorecard">Scorecard</TabsTrigger>
            <TabsTrigger value="stats">Stats</TabsTrigger>
            <TabsTrigger value="ask">Ask the Match</TabsTrigger>
          </TabsList>
          <TabsContent value="commentary"><CommentaryFeed /></TabsContent>
          <TabsContent value="scorecard"><Scorecard matchId={matchId} /></TabsContent>
          <TabsContent value="stats"><Suspense fallback={<Skeleton className="m-5 h-64" />}><MatchStats matchId={matchId} /></Suspense></TabsContent>
          <TabsContent value="ask"><AskPanel matchId={matchId} /></TabsContent>
        </Tabs>
        <div className="space-y-5">
          <PredictCard matchId={matchId} />
          <RecentBalls />
          <Chat matchId={matchId} className="h-[30rem]" />
        </div>
      </div>
    </div>
  );
}
