import { LiveBadge } from '@/components/LiveBadge';
import { OverTray } from '@/components/OverTray';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, plural } from '@/lib/utils';
import { useMatch } from '@/stores/match';

function Batter({ batter, onStrike }) {
  if (!batter) return null;
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={cn('truncate', onStrike ? 'font-semibold' : 'text-muted')}>
        {batter.name}
        {onStrike && <span className="ml-2 rounded-md bg-pitch/15 px-1.5 py-0.5 text-xs font-semibold text-pitch">On strike</span>}
      </dt>
      <dd className="shrink-0 tabular-nums">
        <span className="score text-lg">{batter.runs}</span>
        <span className="ml-1 text-sm text-muted">({batter.balls})</span>
      </dd>
    </div>
  );
}

function situation({ innings, previousInnings, result }) {
  if (result) return result;
  if (innings.isComplete) return `${innings.battingTeam.name} finish on ${innings.runs}. ${innings.bowlingTeam.name} bat next.`;
  if (innings.target !== null) {
    return `${innings.battingTeam.name} need ${plural(innings.runsNeeded, 'run')} from ${plural(innings.ballsLeft, 'ball')}`;
  }
  return previousInnings ? '' : `${innings.battingTeam.name} batting first against ${innings.bowlingTeam.name}`;
}

export function ScoreHeader() {
  const snapshot = useMatch((s) => s.snapshot);
  if (!snapshot) {
    return (
      <section role="status" className="panel space-y-5 p-5 sm:p-7">
        <span className="sr-only">Loading the match</span>
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-20 w-72 max-w-full" />
        <Skeleton className="h-14 w-full max-w-md rounded-full" />
      </section>
    );
  }

  const { innings, previousInnings, striker, nonStriker, bowler, partnership, freeHit } = snapshot;
  return (
    <section aria-label="Live score" className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-7">
        <div>
          <h1 className="font-semibold">{snapshot.title}</h1>
          <p className="text-sm text-muted">Game {snapshot.game} at {snapshot.venue}</p>
        </div>
        <LiveBadge status={snapshot.status} />
      </div>

      {!innings ? (
        <p className="px-5 py-10 text-muted sm:px-7">Waiting for the first ball.</p>
      ) : (
        <>
          <div className="grid gap-x-10 gap-y-6 px-5 py-6 sm:px-7 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]">
            <div>
              <p className="flex items-center gap-2 font-semibold">
                <span aria-hidden="true" className="h-5 w-1.5 rounded-full" style={{ background: innings.battingTeam.color }} />
                {innings.battingTeam.name}
              </p>
              <p className="mt-1 flex flex-wrap items-end gap-x-5 gap-y-1">
                <span className="score text-7xl leading-none sm:text-8xl">
                  {innings.runs}
                  <span className="text-muted">/{innings.wickets}</span>
                </span>
                <span className="pb-1.5 text-lg">
                  <span className="score">{innings.overs}</span> <span className="text-muted">of {snapshot.oversPerInnings} overs</span>
                </span>
              </p>
              <p className="mt-4 max-w-prose text-pretty" aria-live="polite">{situation(snapshot)}</p>
              <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
                <div className="flex gap-1.5"><dt>Run rate</dt><dd className="font-semibold text-ink tabular-nums">{innings.runRate.toFixed(2)}</dd></div>
                {innings.requiredRate !== null && !innings.isComplete && (
                  <div className="flex gap-1.5"><dt>Required</dt><dd className="font-semibold text-ink tabular-nums">{innings.requiredRate.toFixed(2)}</dd></div>
                )}
                {previousInnings && (
                  <div className="flex gap-1.5">
                    <dt>{previousInnings.battingTeam.name}</dt>
                    <dd className="font-semibold text-ink tabular-nums">{previousInnings.runs}/{previousInnings.wickets} ({previousInnings.overs})</dd>
                  </div>
                )}
              </dl>
            </div>

            <dl className="space-y-3 lg:border-l lg:border-line/70 lg:pl-8">
              <Batter batter={striker} onStrike />
              <Batter batter={nonStriker} />
              {partnership && !innings.isComplete && (
                <div className="flex justify-between gap-3 text-sm text-muted">
                  <dt>Partnership</dt>
                  <dd className="tabular-nums">{partnership.runs} off {partnership.balls}</dd>
                </div>
              )}
              {bowler && (
                <div className="flex items-baseline justify-between gap-3 border-t border-line/70 pt-3">
                  <dt className="truncate"><span className="sr-only">Bowler: </span>{bowler.name}</dt>
                  <dd className="shrink-0 tabular-nums">
                    <span className="score text-lg">{bowler.wickets}/{bowler.runs}</span>
                    <span className="ml-1 text-sm text-muted">({bowler.overs})</span>
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <div className="border-t border-line/70 bg-raised/30 px-5 py-4 sm:px-7">
            <OverTray over={snapshot.currentOver} />
            {freeHit && <p className="mt-3 text-sm font-semibold text-extra">The next ball is a free hit.</p>}
          </div>
        </>
      )}
    </section>
  );
}
