import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Accent, Card } from '@/components/Card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCrowd, usePredict, usePredictions } from '@/hooks/queries';
import { cn, plural } from '@/lib/utils';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';

const OPTIONS = [
  { bucket: '0-5', note: 'Tight over', bar: 'bg-light-outline' },
  { bucket: '6-10', note: 'Steady scoring', bar: 'bg-gradient-to-r from-light-primary to-light-primary-container' },
  { bucket: '11+', note: 'Big over', bar: 'bg-light-secondary' },
];

/** The featured question: choose a range, then lock it in. */
export function PredictHero({ matchId }) {
  const { pathname } = useLocation();
  const user = useAuth((s) => s.user);
  const next = useMatch((s) => s.snapshot?.nextOver);
  const currentInnings = useMatch((s) => s.snapshot?.innings?.number);
  const { data } = usePredictions(matchId);
  const crowd = useCrowd(matchId, next).data;
  const predict = usePredict(matchId);
  // Remembered with its over, so a choice never carries across to the next one.
  const [draft, setDraft] = useState(null);

  if (!next) return <Card><Skeleton className="h-48" /></Card>;

  const thisOver = (p) => p?.innings === next.innings && p?.over === next.over;
  const locked = data?.predictions.find(thisOver)?.bucket;
  const selected = locked ?? (thisOver(draft) ? draft.bucket : null);
  const newInnings = currentInnings !== undefined && next.innings !== currentInnings;
  // A refusal belongs to the over it was sent for.
  const failed = predict.isError && thisOver(predict.variables);
  const share = (bucket) => (crowd?.total ? Math.round((crowd.buckets[bucket] * 100) / crowd.total) : 0);

  return (
    <Card aria-labelledby="hero-title" className="relative animate-enter gap-gutter-lg overflow-hidden bg-gradient-to-b from-light-surface-container-lowest to-light-surface-container-low/50">
      <Accent className="from-light-primary via-light-primary to-light-secondary" />
      <header className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span className="rounded-full bg-light-surface-variant px-gutter-sm py-gutter-xs text-label-sm text-light-primary">Next over</span>
            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{plural(crowd?.total ?? 0, 'fan')} predicted</span>
          </div>
          <h2 id="hero-title" className="font-headline text-headline-lg text-balance">How many runs in over {next.over}{newInnings && ' of the next innings'}?</h2>
          <p className="max-w-prose text-body-md text-pretty text-light-on-surface-variant">The right range earns 10 points, a neighbouring one 3.</p>
        </div>
        <div className="flex shrink-0 flex-col items-end rounded-md border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm">
          <span className="text-label-sm text-light-on-surface-variant">Closes</span>
          <span className="font-mono text-mono-md text-light-primary">At first ball</span>
        </div>
      </header>

      <div role="group" aria-labelledby="hero-title" className="grid grid-cols-1 gap-gutter-md sm:grid-cols-3">
        {OPTIONS.map(({ bucket, note, bar }) => (
          <button key={bucket} type="button" aria-pressed={selected === bucket}
            disabled={!user || Boolean(locked) || predict.isPending}
            onClick={() => { setDraft({ ...next, bucket }); predict.reset(); }}
            className="flex flex-col gap-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md text-left transition-all duration-state-change enabled:hover:-translate-y-0.5 enabled:hover:border-light-primary enabled:hover:shadow-sm aria-pressed:border-2 aria-pressed:border-light-primary aria-pressed:bg-light-surface-variant">
            <span className="flex items-center justify-between gap-gutter-sm">
              <span className="font-headline text-headline-md tabular-nums">{bucket} runs</span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{crowd?.total ? `${share(bucket)}%` : '-'}</span>
            </span>
            <span aria-hidden="true" className="h-2 w-full overflow-hidden rounded-full bg-light-surface-container">
              <span className={cn('block h-full rounded-full transition-[width] duration-state-change', bar)} style={{ width: `${share(bucket)}%` }} />
            </span>
            <span className="text-body-sm text-light-on-surface-variant">{note} • +10 pts</span>
          </button>
        ))}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-outline-variant pt-gutter-sm">
        <p role="status" className={cn('text-body-sm', failed ? 'text-light-error' : 'text-light-on-surface-variant')}>
          {!user ? 'Log in to lock your pick.'
            : failed ? predict.error.message
              : locked ? `Locked: ${locked} for over ${next.over}. The result comes at the end of the over.`
                : selected ? `Selected ${selected} for over ${next.over}. Lock it before the first ball.` : 'Pick a range.'}
        </p>
        {user
          ? <Button disabled={!selected || Boolean(locked) || predict.isPending} onClick={() => predict.mutate({ innings: next.innings, over: next.over, bucket: selected })}>
              {locked ? 'Prediction locked' : 'Lock prediction'}
            </Button>
          : <Button asChild><Link to="/login" state={{ from: pathname }}>Log in</Link></Button>}
      </footer>
    </Card>
  );
}
