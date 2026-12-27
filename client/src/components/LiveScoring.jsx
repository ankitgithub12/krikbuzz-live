import { Card } from '@/components/Card';
import { Icon } from '@/components/Layout';
import { OverDots } from '@/components/OverDots';
import { PlayerName } from '@/components/PlayerName';
import { situation } from '@/components/ScoreHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, plural } from '@/lib/utils';
import { useMatch } from '@/stores/match';

const Figure = ({ label, value, tone }) => (
  <div className="flex flex-col">
    <dt className="text-label-sm text-light-on-surface-variant">{label}</dt>
    <dd className={cn('font-mono text-mono-md tabular-nums', tone)}>{value}</dd>
  </div>
);
const num = 'py-gutter-sm pl-gutter-sm text-right font-mono text-mono-sm tabular-nums text-light-on-surface-variant';

function BatterRow({ batter, onStrike }) {
  if (!batter) return null;
  return (
    <tr className={cn(onStrike && 'bg-light-surface-container-lowest/75')}>
      <th scope="row" className="py-gutter-sm pl-gutter-xs text-left font-normal">
        <span className="flex flex-wrap items-center gap-gutter-sm">
          <PlayerName id={batter.playerId} className={onStrike ? 'font-title text-title-md' : 'text-body-lg'}>{batter.name}</PlayerName>
          {onStrike && (
            <span className="inline-flex items-center gap-gutter-xs rounded-full bg-light-surface-variant px-gutter-sm py-gutter-xs text-label-sm text-light-primary">
              <span aria-hidden="true" className="live-dot size-1.5 rounded-full bg-light-primary text-light-primary" />On strike
            </span>
          )}
        </span>
      </th>
      <td className="py-gutter-sm pl-gutter-sm text-right font-headline text-title-md tabular-nums">{batter.runs}</td>
      <td className={num}>{batter.balls}</td>
      <td className={cn(num, 'text-light-secondary!')}>{batter.fours}</td>
      <td className={num}>{batter.sixes}</td>
      <td className={cn(num, 'pr-gutter-xs text-light-primary!')}>{batter.strikeRate.toFixed(1)}</td>
    </tr>
  );
}

export function LiveScoring() {
  const snapshot = useMatch((s) => s.snapshot);
  if (!snapshot) return <Card role="status"><span className="sr-only">Loading the match</span><Skeleton className="h-64" /></Card>;
  const { innings, striker, nonStriker, bowler, partnership, currentOver, freeHit } = snapshot;
  if (!innings) return <Card><p className="text-light-on-surface-variant">Waiting for the first ball.</p></Card>;

  return (
    <Card aria-label="Live score" className="animate-enter gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-lg">
        <div className="flex flex-wrap items-baseline gap-gutter-md">
          <span className="flex items-center gap-gutter-sm">
            <span aria-hidden="true" className="h-5 w-1.5 rounded-full bg-light-secondary" />
            <span className="font-headline text-title-lg">{innings.battingTeam.name}</span>
          </span>
          <span className="font-display text-display-xl tabular-nums">{innings.runs}/{innings.wickets}</span>
          <span className="font-mono text-mono-md text-light-primary tabular-nums">{innings.overs} / {snapshot.oversPerInnings} ov</span>
        </div>
        <dl className="flex flex-wrap items-center gap-gutter-lg">
          <Figure label="CRR" value={innings.runRate.toFixed(2)} tone="text-light-primary" />
          {innings.target !== null && !innings.isComplete
            ? <Figure label="RRR" value={innings.requiredRate?.toFixed(2) ?? '-'} tone="text-light-secondary" />
            : <Figure label="Projected" value={innings.projected} tone="text-light-secondary" />}
          {partnership && <Figure label="Partnership" value={`${partnership.runs} (${partnership.balls})`} />}
        </dl>
      </div>
      <p aria-live="polite" className="text-body-sm text-light-on-surface-variant empty:hidden">{situation(snapshot)}</p>

      <div className="flex flex-col gap-gutter-md rounded-md border border-light-outline-variant/60 bg-gradient-to-br from-light-surface-container-low to-light-surface-variant/45 p-gutter-md">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-light-outline-variant">
                {['Batter', 'R', 'B', '4s', '6s', 'SR'].map((h, i) => (
                  <th key={h} scope="col" className={cn('pb-gutter-xs text-label-sm text-light-on-surface-variant', i && 'pl-gutter-sm text-right')}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              <BatterRow batter={striker} onStrike />
              <BatterRow batter={nonStriker} />
            </tbody>
          </table>
        </div>
        {bowler && (
          <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-outline-variant pt-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <Icon name="sports_baseball" className="text-title-md text-light-tertiary" />
              <PlayerName id={bowler.playerId} className="font-title text-title-md">{bowler.name}</PlayerName>
              {currentOver && <span className="text-body-sm text-light-on-surface-variant">Bowling Over {currentOver.over}</span>}
            </div>
            <div className="flex items-center gap-gutter-md font-mono text-mono-sm tabular-nums">
              <span aria-label={`${bowler.overs} overs, ${bowler.maidens} maidens, ${bowler.runs} runs, ${bowler.wickets} wickets`} className="text-light-on-surface-variant">
                {bowler.overs}-{bowler.maidens}-{bowler.runs}-{bowler.wickets}
              </span>
              <span>Econ {bowler.economy.toFixed(2)}</span>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-outline-variant pt-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span className="text-label-md text-light-on-surface-variant">This over</span>
          <OverDots over={currentOver} size="size-8" />
        </div>
        {currentOver && <span className="text-label-md text-light-primary tabular-nums">Over {currentOver.over}: {plural(currentOver.runs, 'run')}</span>}
        {freeHit && <span className="text-label-md text-light-tertiary">Free hit next</span>}
      </div>
    </Card>
  );
}
