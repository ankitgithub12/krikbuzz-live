import * as TabsPrimitive from '@radix-ui/react-tabs';
import { Link, useLocation } from 'react-router';
import { Accent, Card, CardTitle } from '@/components/Card';
import { Icon } from '@/components/Layout';
import { IconBadge, LivePill, Metric, PageBanner, useScoreLine } from '@/components/PageBanner';
import { PointsCard } from '@/components/PointsCard';
import { QueryState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { useLeaderboard } from '@/hooks/queries';
import { percent, TIERS, tierFor } from '@/lib/tiers';
import { cn, DEMO_MATCH_ID, plural } from '@/lib/utils';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';

const RANK = ['bg-light-primary text-light-on-primary', 'bg-light-secondary text-light-on-secondary', 'bg-light-tertiary text-light-on-tertiary'];
const rankTone = (rank) => RANK[rank - 1] ?? 'bg-light-surface-container text-light-on-surface-variant';

function Podium({ rows, points }) {
  return (
    <section aria-label="Top 3 predictors" className="grid grid-cols-1 items-stretch gap-gutter-md md:grid-cols-3">
      {rows.slice(0, 3).map((row, i) => (
        <article key={row.userId} className={cn('relative flex animate-enter flex-col justify-between gap-gutter-md overflow-hidden rounded-lg border bg-light-surface-container-lowest p-gutter-lg shadow-sm',
          i === 0 ? 'border-light-primary/40 bg-gradient-to-b from-light-surface-variant/50 to-light-surface-container-lowest' : 'border-light-outline-variant')}>
          <div aria-hidden="true" className={cn('absolute inset-x-0 top-0 h-1', ['bg-light-primary', 'bg-light-secondary', 'bg-light-tertiary'][i])} />
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className={cn('inline-flex items-center gap-gutter-xs rounded-full px-gutter-sm py-gutter-xs text-label-sm tabular-nums', rankTone(row.rank))}>
              {i === 0 && <Icon name="workspace_premium" className="text-label-md" />}#{row.rank}
            </span>
            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{row.streak}x streak</span>
          </div>
          <div className="flex min-w-0 flex-col gap-gutter-xs">
            <h2 className="truncate font-headline text-title-lg">{row.name}</h2>
            <span className="text-body-sm text-light-on-surface-variant">{tierFor(points(row)).name} • {percent(row.exact, row.predictions)} exact</span>
          </div>
          <div className="flex items-baseline justify-between gap-gutter-sm border-t border-light-outline-variant/60 pt-gutter-sm">
            <span className="text-label-sm text-light-on-surface-variant">Points</span>
            <span className={cn('font-headline text-headline-md tabular-nums', i === 0 && 'text-light-primary')}>{row.points} pts</span>
          </div>
        </article>
      ))}
    </section>
  );
}

const CELL = 'px-gutter-sm py-gutter-sm first:pl-gutter-md last:pr-gutter-md';

function Standings({ rows, me, userId, points, perGame }) {
  if (rows.length === 0) {
    return <p className="text-body-md text-light-on-surface-variant">No points yet. The first scored prediction takes the lead.</p>;
  }
  const heads = ['Rank', 'Predictor', perGame ? 'Streak' : 'Games', perGame ? 'Exact' : 'Exact %', 'Points'];
  return (
    <>
      <div className="overflow-x-auto rounded-md border border-light-outline-variant/60 bg-light-surface-container-low">
        <table className="w-full text-left">
          <thead className="bg-light-surface-container/60">
            <tr className="border-b border-light-outline-variant">
              {heads.map((head, i) => <th key={head} scope="col" className={cn(CELL, 'text-label-sm font-normal text-light-on-surface-variant', i === 4 && 'text-right')}>{head}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant/60">
            {rows.map((row) => (
              <tr key={row.userId} className={cn(row.userId === userId && 'bg-light-surface-variant/50')}>
                <td className={CELL}><span className={cn('inline-flex size-6 items-center justify-center rounded-full font-mono text-mono-sm tabular-nums', rankTone(row.rank))}>{row.rank}</span></td>
                <th scope="row" className={cn(CELL, 'w-full max-w-0 font-normal')}>
                  <span className="block truncate font-title text-title-md">{row.name}{row.userId === userId && ' (you)'}</span>
                  <span className="block text-body-sm text-light-on-surface-variant">{tierFor(points(row)).name}</span>
                </th>
                <td className={cn(CELL, 'font-mono text-mono-sm tabular-nums')}>{perGame ? `${row.streak}x` : row.games}</td>
                <td className={cn(CELL, 'font-mono text-mono-sm whitespace-nowrap tabular-nums')}>{perGame ? `${row.exact} / ${row.predictions}` : percent(row.exact, row.predictions)}</td>
                <td className={cn(CELL, 'text-right font-headline text-title-md whitespace-nowrap tabular-nums', row.rank === 1 && 'text-light-primary')}>{row.points} pts</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {me && !rows.some((r) => r.userId === userId) && <p className="text-body-md">You are ranked <b>{me.rank}</b> with {plural(me.points, 'point')}.</p>}
    </>
  );
}

const TAB = 'rounded-full px-gutter-md py-gutter-xs text-label-md text-light-on-surface-variant data-[state=active]:bg-light-primary data-[state=active]:text-light-on-primary';

export function LeaderboardPage() {
  const { pathname } = useLocation();
  const user = useAuth((s) => s.user);
  const game = useMatch((s) => s.snapshot?.game);
  const all = useLeaderboard(DEMO_MATCH_ID);
  const current = useLeaderboard(DEMO_MATCH_ID, game);
  const scoreLine = useScoreLine();
  const rows = all.data?.leaderboard ?? [];
  // Titles come from all-time points, whichever table is on screen.
  const points = (row) => rows.find((r) => r.userId === row.userId)?.points ?? row.points;
  const me = all.data?.me;

  return (
    <div className="flex flex-col gap-gutter-lg">
      <PageBanner lead={<IconBadge icon="emoji_events" />} title="Predictor Ranks & Standings" badges={<LivePill />}
        subtitle={[scoreLine, 'Standings update after every settled over'].filter(Boolean).join(' • ')}>
        <Metric icon="group" tone="text-light-secondary" label="Predictors" value={rows.length >= 100 ? '100+' : rows.length} />
        {rows[0] && <Metric highlight label="Leader" value={`${rows[0].points} pts`} />}
      </PageBanner>

      <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-gutter-lg lg:col-span-8">
          <Podium rows={rows} points={points} />
          <Card aria-label="Standings" className="animate-enter">
            <TabsPrimitive.Root defaultValue="all" className="flex flex-col gap-gutter-md">
              <header className="flex flex-wrap items-center justify-between gap-gutter-md">
                <CardTitle>Standings</CardTitle>
                <TabsPrimitive.List aria-label="Leaderboard scope" className="inline-flex gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container-low p-gutter-xs">
                  {game && <TabsPrimitive.Trigger value="game" className={TAB}>Game {game}</TabsPrimitive.Trigger>}
                  <TabsPrimitive.Trigger value="all" className={TAB}>All games</TabsPrimitive.Trigger>
                </TabsPrimitive.List>
              </header>
              <TabsPrimitive.Content value="all">
                <QueryState query={all}>{(data) => <Standings rows={data.leaderboard} me={data.me} userId={user?.id} points={points} />}</QueryState>
              </TabsPrimitive.Content>
              <TabsPrimitive.Content value="game">
                <QueryState query={current}>{(data) => <Standings rows={data.leaderboard} me={data.me} userId={user?.id} points={points} perGame />}</QueryState>
              </TabsPrimitive.Content>
            </TabsPrimitive.Root>
          </Card>
        </div>

        <div className="flex flex-col gap-gutter-lg lg:col-span-4">
          <Card aria-label="Your standing" className="relative animate-enter overflow-hidden">
            <Accent className="from-light-primary via-light-primary to-light-secondary" />
            <CardTitle>Your standing</CardTitle>
            <p className="text-body-md text-pretty text-light-on-surface-variant">
              {!user ? 'Log in to lock your next pick and climb the leaderboard.'
                : me ? `You are ranked ${me.rank} with ${plural(me.points, 'point')}. Title: ${tierFor(me.points).name}.`
                  : 'You are not ranked yet. Your first scored prediction puts you on the board.'}
            </p>
            <Button asChild className="w-full">
              {user ? <Link to="/predictions">Predict the next over</Link> : <Link to="/login" state={{ from: pathname }}>Log in to claim rank</Link>}
            </Button>
          </Card>
          <Card aria-label="Rank tiers" className="animate-enter">
            <CardTitle>Rank tiers</CardTitle>
            <ul className="flex flex-col gap-gutter-sm">
              {TIERS.map((tier) => (
                <li key={tier.name} className="flex items-center justify-between gap-gutter-sm rounded-md bg-light-surface-container-low px-gutter-md py-gutter-sm">
                  <span className="flex items-center gap-gutter-xs text-label-md"><span aria-hidden="true" className={cn('size-2.5 rounded-full', tier.dot)} />{tier.name}</span>
                  <span className={cn('font-mono text-mono-sm tabular-nums', tier.text)}>{tier.min}+ pts</span>
                </li>
              ))}
            </ul>
          </Card>
          <PointsCard title="How points add up" />
        </div>
      </div>
    </div>
  );
}
