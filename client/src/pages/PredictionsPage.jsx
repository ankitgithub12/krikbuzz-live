import { Target } from 'lucide-react';
import { LoginPrompt } from '@/components/LoginPrompt';
import { PredictCard } from '@/components/PredictCard';
import { EmptyState, QueryState } from '@/components/States';
import { usePredictions } from '@/hooks/queries';
import { cn, DEMO_MATCH_ID, plural } from '@/lib/utils';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';

function outcome(p) {
  if (p.status === 'SCORED') return { text: `${p.points} pts`, tone: p.points === 10 ? 'text-pitch' : p.points ? 'text-extra' : 'text-muted', note: `The over went for ${plural(p.actualRuns, 'run')}` };
  if (p.status === 'VOID') return { text: 'Not counted', tone: 'text-muted', note: 'The innings ended before this over' };
  return { text: 'Waiting', tone: 'text-ink', note: 'Scored when the over ends' };
}

export function PredictionsPage() {
  const user = useAuth((s) => s.user);
  const query = usePredictions(DEMO_MATCH_ID);
  const innings = useMatch((s) => s.snapshot?.innings);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Predictions</h1>
      {innings && <p className="text-muted">{innings.battingTeam.name} are {innings.runs}/{innings.wickets} after {innings.overs} overs.</p>}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)]">
        <PredictCard matchId={DEMO_MATCH_ID} />
        <section aria-labelledby="history-title" className="panel overflow-hidden">
          <h2 id="history-title" className="border-b border-line/70 px-4 py-3.5 font-semibold sm:px-5">Your predictions</h2>
          {!user ? (
            <div className="p-5"><LoginPrompt>Log in to see your predictions.</LoginPrompt></div>
          ) : (
            <QueryState query={query}>
              {({ predictions }) =>
                predictions.length === 0 ? (
                  <EmptyState icon={Target} title="No predictions yet">Pick a range for the next over to get started.</EmptyState>
                ) : (
                  <ul className="divide-y divide-line/50">
                    {predictions.map((p) => {
                      const { text, tone, note } = outcome(p);
                      return (
                        <li key={p.id} className="flex items-center gap-4 px-4 py-3 sm:px-5">
                          <span className="score w-16 shrink-0 rounded-lg bg-raised py-2 text-center">{p.bucket}</span>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">Over {p.over}</p>
                            <p className="text-sm text-muted">{note}. Game {Math.ceil(p.innings / 2)}, {p.innings % 2 ? 'first' : 'second'} innings</p>
                          </div>
                          <span className={cn('shrink-0 font-bold tabular-nums', tone)}>{text}</span>
                        </li>
                      );
                    })}
                  </ul>
                )
              }
            </QueryState>
          )}
        </section>
      </div>
    </div>
  );
}
