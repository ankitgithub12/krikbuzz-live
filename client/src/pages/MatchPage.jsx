import * as TabsPrimitive from '@radix-ui/react-tabs';
import { lazy, Suspense } from 'react';
import { Link, useParams } from 'react-router';
import { AdminControls } from '@/components/AdminControls';
import { AskPanel } from '@/components/AskPanel';
import { Accent, Card, CardTitle } from '@/components/Card';
import { CommentaryFeed, useBallFilter } from '@/components/CommentaryFeed';
import { InningsSummaries } from '@/components/InningsSummaries';
import { LiveBadge } from '@/components/LiveBadge';
import { LiveScoring } from '@/components/LiveScoring';
import { MatchSidebar } from '@/components/MatchSidebar';
import { Scorecard } from '@/components/Scorecard';
import { TeamBadges } from '@/components/ScoreHeader';
import { Squads } from '@/components/Squads';
import { EmptyState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DEMO_MATCH_ID } from '@/lib/utils';
import { useMatch } from '@/stores/match';

// Recharts is by far the largest dependency, so load it only when needed.
const MatchStats = lazy(() => import('@/components/MatchStats').then((m) => ({ default: m.MatchStats })));

const TABS = [['commentary', 'Commentary'], ['scorecard', 'Scorecard'], ['overs', 'Overs'], ['squads', 'Squads'], ['ask', 'Ask the Match']];

function MatchHeading() {
  const snapshot = useMatch((s) => s.snapshot);
  if (!snapshot) return <Skeleton className="h-11 w-72 max-w-full" />;
  return (
    <div className="flex flex-wrap items-center gap-gutter-md">
      <TeamBadges teams={snapshot.teams} className="size-9 text-label-md" />
      <div className="flex flex-col gap-gutter-xs">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <h1 className="font-headline text-headline-md">{snapshot.title}</h1>
          <LiveBadge status={snapshot.status} />
        </div>
        <p className="text-body-sm text-light-on-surface-variant">Game {snapshot.game} • {snapshot.venue} • T20 Match Centre</p>
      </div>
    </div>
  );
}

function Commentary({ matchId }) {
  const [match, filters] = useBallFilter();
  return (
    <>
      <LiveScoring />
      <InningsSummaries matchId={matchId} />
      <Card aria-label="Ball-by-ball commentary">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-md">
            <CardTitle>Ball-by-ball commentary</CardTitle>
            {filters}
          </div>
          <span className="text-body-sm text-light-on-surface-variant">Auto-updating live</span>
        </header>
        <CommentaryFeed matchId={matchId} match={match} banners />
      </Card>
    </>
  );
}

export function MatchPage() {
  const { matchId } = useParams();
  if (matchId !== DEMO_MATCH_ID) {
    return <EmptyState title="Match not found" action={<Button asChild><Link to="/matches">See live matches</Link></Button>} />;
  }
  return (
    <TabsPrimitive.Root defaultValue="commentary" className="flex flex-col gap-gutter-lg">
      <section className="relative flex animate-enter flex-wrap items-center justify-between gap-gutter-md overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-md shadow-sm sm:px-gutter-lg">
        <Accent />
        <MatchHeading />
        <TabsPrimitive.List aria-label="Match centre sections" className="flex max-w-full items-center gap-gutter-xs overflow-x-auto py-gutter-xs">
          {TABS.map(([value, label]) => (
            <TabsPrimitive.Trigger key={value} value={value}
              className="rounded-full bg-light-surface-container-low px-gutter-md py-gutter-sm text-label-md whitespace-nowrap text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container data-[state=active]:bg-light-primary data-[state=active]:text-light-on-primary data-[state=active]:shadow-sm">
              {label}
            </TabsPrimitive.Trigger>
          ))}
        </TabsPrimitive.List>
      </section>
      <AdminControls matchId={matchId} />
      <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <TabsPrimitive.Content value="commentary" className="flex flex-col gap-gutter-lg"><Commentary matchId={matchId} /></TabsPrimitive.Content>
          <TabsPrimitive.Content value="scorecard" className="panel overflow-hidden"><Scorecard matchId={matchId} /></TabsPrimitive.Content>
          <TabsPrimitive.Content value="overs" className="panel overflow-hidden"><Suspense fallback={<Skeleton className="m-5 h-64" />}><MatchStats matchId={matchId} /></Suspense></TabsPrimitive.Content>
          <TabsPrimitive.Content value="squads" className="panel p-gutter-lg"><Squads matchId={matchId} /></TabsPrimitive.Content>
          <TabsPrimitive.Content value="ask" className="panel overflow-hidden"><AskPanel matchId={matchId} /></TabsPrimitive.Content>
        </div>
        <MatchSidebar matchId={matchId} />
      </div>
    </TabsPrimitive.Root>
  );
}
