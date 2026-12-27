import { Accent, Card } from '@/components/Card';
import { Icon } from '@/components/Layout';
import { LiveBadge } from '@/components/LiveBadge';
import { OverDots } from '@/components/OverDots';
import { PlayerName } from '@/components/PlayerName';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, initials, plural } from '@/lib/utils';
import { useMatch } from '@/stores/match';

export function situation({ innings, previousInnings, result }) {
  if (result) return result;
  if (innings.isComplete) return `${innings.battingTeam.name} finish on ${innings.runs}. ${innings.bowlingTeam.name} bat next.`;
  if (innings.target !== null) return `${innings.battingTeam.name} need ${plural(innings.runsNeeded, 'run')} from ${plural(innings.ballsLeft, 'ball')}`;
  return previousInnings ? '' : `${innings.battingTeam.name} batting first against ${innings.bowlingTeam.name}`;
}

export const TeamBadges = ({ teams, className }) => (
  <div aria-hidden="true" className="flex items-center -space-x-2">
    {teams.map((team, i) => (
      <span key={team.id} className={cn('inline-flex size-10 items-center justify-center rounded-full border-2 border-light-surface-container-lowest font-headline text-label-lg shadow-sm', i ? 'bg-light-tertiary text-light-on-tertiary' : 'bg-light-secondary text-light-on-secondary', className)}>
        {initials(team.name)}
      </span>
    ))}
  </div>
);

const Figure = ({ label, value, tone }) => (
  <div className="flex flex-col">
    <dt className="text-label-sm text-light-on-surface-variant">{label}</dt>
    <dd className={cn('font-mono text-mono-md tabular-nums', tone)}>{value}</dd>
  </div>
);

function Batter({ batter, onStrike }) {
  if (!batter) return null;
  return (
    <div className={cn('flex items-center justify-between gap-gutter-sm rounded-md px-gutter-sm py-gutter-xs', onStrike && 'border border-light-primary/25 bg-light-surface-container-lowest/85')}>
      <div className="flex flex-wrap items-center gap-gutter-sm">
        <PlayerName id={batter.playerId} className={onStrike ? 'font-title text-title-md' : 'text-body-lg'}>{batter.name}</PlayerName>
        {onStrike && (
          <span className="inline-flex items-center gap-gutter-xs rounded-full bg-light-surface-variant px-gutter-sm py-gutter-xs text-label-sm text-light-primary">
            <span aria-hidden="true" className="live-dot size-1.5 rounded-full bg-light-primary text-light-primary" />On strike
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-gutter-sm tabular-nums">
        <span className={cn('font-mono text-mono-sm', onStrike ? 'text-light-primary' : 'text-light-secondary')}>SR {batter.strikeRate.toFixed(1)}</span>
        <span className="font-headline text-title-lg">{batter.runs}</span>
        <span className="font-mono text-mono-sm text-light-on-surface-variant">({batter.balls})</span>
      </div>
    </div>
  );
}

export function ScoreHeader() {
  const snapshot = useMatch((s) => s.snapshot);
  if (!snapshot) {
    return (
      <Card role="status">
        <span className="sr-only">Loading the match</span>
        <Skeleton className="h-6 w-48" /><Skeleton className="h-20 w-72 max-w-full" /><Skeleton className="h-14 w-full max-w-md" />
      </Card>
    );
  }

  const { innings, striker, nonStriker, bowler, partnership, freeHit, currentOver } = snapshot;
  return (
    <Card aria-label="Live score" className="relative animate-enter gap-gutter-lg overflow-hidden">
      <Accent />
      <header className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <TeamBadges teams={snapshot.teams} />
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-balance">{snapshot.title}</h1>
            <p className="text-body-md text-light-on-surface-variant">Game {snapshot.game} at {snapshot.venue}</p>
          </div>
        </div>
        <LiveBadge status={snapshot.status} />
      </header>

      {!innings ? <p className="text-light-on-surface-variant">Waiting for the first ball.</p> : (
        <>
          <div className="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-12">
            <div className="flex flex-col justify-between gap-gutter-md rounded-md border border-light-outline-variant/60 bg-gradient-to-br from-light-surface-container-low to-light-surface-variant/55 p-gutter-lg md:col-span-5">
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <span aria-hidden="true" className="h-5 w-1.5 rounded-full bg-light-secondary" />
                  <span className="font-headline text-title-lg">{innings.battingTeam.name}</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-gutter-md">
                  <span className="font-display text-display-xl tabular-nums">{innings.runs}/{innings.wickets}</span>
                  <span className="font-mono text-mono-md text-light-primary tabular-nums">{innings.overs} of {snapshot.oversPerInnings} overs</span>
                </div>
              </div>
              <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant pt-gutter-sm">
                <p aria-live="polite" className="text-body-sm text-pretty text-light-on-surface-variant">{situation(snapshot)}</p>
                <dl className="grid grid-cols-3 gap-gutter-sm pt-gutter-xs">
                  <Figure label="Run rate" value={innings.runRate.toFixed(2)} tone="text-light-primary" />
                  {innings.target !== null && !innings.isComplete
                    ? <Figure label="Required" value={innings.requiredRate?.toFixed(2) ?? '-'} />
                    : <Figure label="Projected" value={innings.projected} />}
                  <Figure label="4s / 6s" value={`${innings.fours} / ${innings.sixes}`} tone="text-light-secondary" />
                </dl>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-low p-gutter-md sm:p-gutter-lg md:col-span-7">
              <div className="flex flex-col gap-gutter-sm">
                <Batter batter={striker} onStrike />
                <Batter batter={nonStriker} />
                {partnership && !innings.isComplete && (
                  <div className="flex items-center justify-between gap-gutter-sm px-gutter-sm pt-gutter-xs text-light-on-surface-variant">
                    <span className="text-body-sm">Partnership</span>
                    <span className="font-mono text-mono-sm tabular-nums">{partnership.runs} off {partnership.balls}</span>
                  </div>
                )}
              </div>
              {bowler && (
                <div className="flex items-center justify-between gap-gutter-sm border-t border-light-outline-variant pt-gutter-md">
                  <div className="flex items-center gap-gutter-sm">
                    <Icon name="sports_baseball" className="text-title-md text-light-tertiary" />
                    <PlayerName id={bowler.playerId} className="font-title text-title-md">{bowler.name}</PlayerName>
                  </div>
                  <div className="flex items-baseline gap-gutter-sm tabular-nums">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">Econ {bowler.economy.toFixed(2)}</span>
                    <span className="font-headline text-title-md">{bowler.wickets}/{bowler.runs}</span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">({bowler.overs})</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-outline-variant pt-gutter-md">
            <OverDots over={currentOver} />
            <div className="flex flex-wrap items-center gap-gutter-md">
              {currentOver && <span className="text-label-lg text-light-primary tabular-nums">Over {currentOver.over}: {plural(currentOver.runs, 'run')}</span>}
              {currentOver && <span className="text-body-sm text-light-on-surface-variant">{currentOver.bowler} bowling</span>}
              {freeHit && <span className="text-label-lg text-light-tertiary">Free hit next</span>}
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
