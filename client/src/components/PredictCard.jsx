import { Link, useLocation } from 'react-router';
import { Accent, Card } from '@/components/Card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCrowd, usePredict, usePredictions } from '@/hooks/queries';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';

const BUCKETS = ['0-5', '6-10', '11+'];

export function PredictCard({ matchId }) {
  const { pathname } = useLocation();
  const user = useAuth((s) => s.user);
  const next = useMatch((s) => s.snapshot?.nextOver);
  const currentInnings = useMatch((s) => s.snapshot?.innings?.number);
  const { data } = usePredictions(matchId);
  const crowd = useCrowd(matchId, next).data;
  const predict = usePredict(matchId);

  if (!next) return <Card><Skeleton className="h-28" /></Card>;

  const chosen = data?.predictions.find((p) => p.innings === next.innings && p.over === next.over)?.bucket;
  const sentForThis = predict.variables?.over === next.over && predict.variables?.innings === next.innings;
  const newInnings = currentInnings !== undefined && next.innings !== currentInnings;
  const share = (bucket) => (crowd?.total ? `${Math.round((crowd.buckets[bucket] * 100) / crowd.total)}%` : '-');

  return (
    <Card aria-labelledby="predict-title" className="relative animate-enter overflow-hidden bg-gradient-to-b from-light-surface-container-lowest to-light-surface-container-low/50">
      <Accent className="from-light-primary via-light-primary to-light-secondary" />
      <header className="flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 id="predict-title" className="font-headline text-title-lg text-balance">How many runs in over {next.over}{newInnings && ' of the next innings'}?</h2>
          <span className="inline-flex shrink-0 items-center gap-gutter-xs rounded-full bg-light-surface-variant px-gutter-sm py-gutter-xs text-label-sm text-light-primary">
            <span aria-hidden="true" className="live-dot size-1.5 rounded-full bg-light-primary text-light-primary" />Open
          </span>
        </div>
        <p className="text-body-sm text-pretty text-light-on-surface-variant">Closes when the first ball is bowled. The right range earns 10 points, a neighbouring one 3.</p>
      </header>

      <div role="group" aria-labelledby="predict-title" className="grid grid-cols-3 gap-gutter-sm">
        {BUCKETS.map((bucket) => (
          <button key={bucket} type="button" aria-pressed={chosen === bucket}
            disabled={!user || Boolean(chosen) || predict.isPending}
            onClick={() => predict.mutate({ ...next, bucket })}
            className="flex flex-col items-center gap-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-md transition-all duration-state-change enabled:hover:-translate-y-0.5 enabled:hover:border-light-primary enabled:hover:bg-light-surface-variant enabled:hover:shadow-sm aria-pressed:border-light-primary aria-pressed:bg-light-surface-variant">
            <span className="font-headline text-headline-md tabular-nums">{bucket}</span>
            <span aria-label={`${share(bucket)} of fans`} className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{share(bucket)}</span>
          </button>
        ))}
      </div>

      <p role="status" className="min-h-5 text-body-sm text-light-on-surface-variant">
        {!user
          ? 'Log in to predict and join the leaderboard.'
          : chosen
            ? `You predicted ${chosen}. The result comes at the end of the over.`
            : sentForThis && predict.isError
              ? <span className="text-light-error">{predict.error.message}</span>
              : 'Pick a range.'}
      </p>
      {!user && <Button asChild className="w-full shadow-sm"><Link to="/login" state={{ from: pathname }}>Log in</Link></Button>}
    </Card>
  );
}
