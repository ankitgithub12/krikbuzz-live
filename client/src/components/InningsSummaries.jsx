import { Card, CardTitle } from '@/components/Card';
import { useSummaries } from '@/hooks/queries';
import { useMatch } from '@/stores/match';

/** How the last two finished innings went. Nothing is shown until one has ended. */
export function InningsSummaries({ matchId }) {
  // A new key part, so the list is fetched again as soon as an innings ends.
  const innings = useMatch((s) => s.snapshot?.innings);
  const summaries = useSummaries(matchId, `${innings?.number}-${innings?.isComplete}`).data;
  if (!summaries?.length) return null;

  return (
    <Card aria-label="Innings summary">
      <CardTitle>Innings summary</CardTitle>
      <ul className="flex flex-col gap-gutter-md">
        {summaries.map((s) => (
          <li key={s.innings} className="flex flex-col gap-gutter-xs rounded-md bg-light-surface-container-low px-gutter-md py-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <h3 className="text-label-lg">{s.battingTeam} {s.runs}/{s.wickets}</h3>
              <span className="text-label-sm text-light-on-surface-variant">
                Game {s.game} • {s.ordinal === 1 ? '1st' : '2nd'} innings • {s.source === 'AI' ? 'AI written' : 'From the scorecard'}
              </span>
            </div>
            <p className="text-body-md">{s.text}</p>
            <ul aria-label="Highlights" className="flex list-disc flex-col gap-gutter-xs pl-5 text-body-sm text-light-on-surface-variant">
              {s.highlights.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </li>
        ))}
      </ul>
    </Card>
  );
}
