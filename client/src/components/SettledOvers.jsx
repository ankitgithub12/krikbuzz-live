import { Card, CardTitle } from '@/components/Card';
import { QueryState } from '@/components/States';
import { usePredictions, useScorecard } from '@/hooks/queries';
import { gameOf, outcomeChip } from '@/lib/tiers';
import { cn, plural } from '@/lib/utils';

const bucketFor = (runs) => (runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+');
const HEAD = 'pb-gutter-xs text-label-sm font-normal text-light-on-surface-variant';

/** The latest finished overs, with what the signed-in fan picked for each. */
export function SettledOvers({ matchId }) {
  const query = useScorecard(matchId);
  const mine = usePredictions(matchId).data?.predictions ?? [];

  return (
    <Card aria-label="Settled over results" className="animate-enter">
      <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <CardTitle>Settled over results</CardTitle>
        <span className="text-body-sm text-light-on-surface-variant">Latest overs</span>
      </header>
      <QueryState query={query}>
        {({ innings }) => {
          const overs = innings.flatMap((inn) => inn.overSummaries
            // The newest over of a running innings is not settled until its sixth legal ball.
            .filter((o, i) => i < inn.overSummaries.length - 1 || inn.isComplete || inn.overs.endsWith('.0'))
            .map((o) => ({ ...o, innings: inn.number }))).slice(-6).reverse();
          if (overs.length === 0) return <p className="text-body-md text-light-on-surface-variant">No over has finished yet.</p>;
          return (
            <div className="overflow-x-auto rounded-md border border-light-outline-variant/60 bg-light-surface-container-low p-gutter-md">
              <table className="w-full border-collapse text-left whitespace-nowrap">
                <thead>
                  <tr className="border-b border-light-outline-variant">
                    <th scope="col" className={HEAD}>Over</th><th scope="col" className={HEAD}>Actual runs</th><th scope="col" className={HEAD}>Winning range</th>
                    <th scope="col" className={cn(HEAD, 'text-right')}>Your pick</th><th scope="col" className={cn(HEAD, 'text-right')}>Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {overs.map((o) => {
                    const pick = mine.find((p) => p.innings === o.innings && p.over === o.over);
                    const chip = outcomeChip(pick);
                    return (
                      <tr key={`${o.innings}-${o.over}`}>
                        <th scope="row" className="py-gutter-sm pr-gutter-md font-title text-title-md tabular-nums">
                          Over {o.over} <span className="font-mono text-mono-sm font-normal text-light-on-surface-variant">G{gameOf(o.innings)}·{o.innings % 2 ? '1st' : '2nd'}</span>
                        </th>
                        <td className="pr-gutter-md font-mono text-mono-sm tabular-nums">{plural(o.runs, 'run')}</td>
                        <td className="pr-gutter-md font-mono text-mono-sm text-light-on-surface-variant">{bucketFor(o.runs)}</td>
                        <td className="pl-gutter-md text-right font-mono text-mono-sm">{pick?.bucket ?? '-'}</td>
                        <td className="pl-gutter-md text-right"><span className={cn('inline-flex rounded-full px-gutter-sm py-gutter-xs font-mono text-mono-sm tabular-nums', chip.tone)}>{chip.text}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        }}
      </QueryState>
    </Card>
  );
}
