import { Check } from 'lucide-react';
import { LoginPrompt } from '@/components/LoginPrompt';
import { Skeleton } from '@/components/ui/skeleton';
import { usePredict, usePredictions } from '@/hooks/queries';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';

const BUCKETS = ['0-5', '6-10', '11+'];

export function PredictCard({ matchId }) {
  const user = useAuth((s) => s.user);
  const next = useMatch((s) => s.snapshot?.nextOver);
  const currentInnings = useMatch((s) => s.snapshot?.innings?.number);
  const { data } = usePredictions(matchId);
  const predict = usePredict(matchId);

  if (!next) return <div className="panel p-5"><Skeleton className="h-28" /></div>;

  const chosen = data?.predictions.find((p) => p.innings === next.innings && p.over === next.over)?.bucket;
  const sentForThis = predict.variables?.over === next.over && predict.variables?.innings === next.innings;
  const newInnings = currentInnings !== undefined && next.innings !== currentInnings;

  return (
    <section aria-labelledby="predict-title" className="panel p-4 sm:p-5">
      <h2 id="predict-title" className="font-semibold">
        How many runs in over {next.over}{newInnings && ' of the next innings'}?
      </h2>
      <p className="mt-1 text-sm text-muted">Closes when the first ball is bowled. The right range earns 10 points, a neighbouring one 3.</p>
      <div role="group" aria-labelledby="predict-title" className="my-4 grid grid-cols-3 gap-2">
        {BUCKETS.map((bucket) => (
          <button key={bucket} type="button" aria-pressed={chosen === bucket}
            disabled={!user || Boolean(chosen) || predict.isPending}
            onClick={() => predict.mutate({ ...next, bucket })}
            className="score relative min-h-16 rounded-xl border border-line bg-night/50 text-xl transition-colors enabled:hover:border-pitch disabled:text-muted aria-pressed:border-pitch aria-pressed:bg-pitch aria-pressed:text-night">
            {bucket}
            {chosen === bucket && <Check aria-hidden="true" className="absolute top-2 right-2 size-4" />}
          </button>
        ))}
      </div>
      {!user ? (
        <LoginPrompt>Log in to predict and join the leaderboard.</LoginPrompt>
      ) : (
        <p role="status" className="min-h-5 text-sm text-muted">
          {chosen
            ? `You predicted ${chosen}. The result comes at the end of the over.`
            : sentForThis && predict.isError
              ? <span className="text-wicket">{predict.error.message}</span>
              : 'Pick a range.'}
        </p>
      )}
    </section>
  );
}
