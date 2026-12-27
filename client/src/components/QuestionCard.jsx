import { Link, useLocation } from 'react-router';
import { Card } from '@/components/Card';
import { useQuestions, usePick } from '@/hooks/queries';
import { cn, plural } from '@/lib/utils';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';

const COPY = {
  POWERPLAY: { card: 'Powerplay', title: () => 'Score after 6 overs?', hint: 'Closes when the third over starts.' },
  BOUNDARY: { card: 'Live question', title: (q) => `First boundary in over ${q.ref}?`, hint: 'Closes when the over starts.' },
  WINNER: { card: 'Match winner poll', title: (q) => `Who wins game ${q.ref}?`, hint: 'Closes when the chase starts.', list: true },
  BATTER: { card: 'Chat poll', title: () => 'Who hits the next boundary?', hint: 'A new poll after every boundary.', list: true },
};

/** One question with the crowd's vote. Answers cannot be changed. */
export function QuestionCard({ matchId, kind }) {
  const { pathname } = useLocation();
  const user = useAuth((s) => s.user);
  const inningsNow = useMatch((s) => s.snapshot?.innings?.number);
  const question = useQuestions(matchId).data?.find((q) => q.kind === kind);
  const pick = usePick(matchId);
  if (!question) return null;

  const { card, title, hint, list } = COPY[kind];
  const { innings, ref, open, mine, total, votes, points, choices } = question;
  const share = (value) => (total ? `${Math.round((votes[value] * 100) / total)}%` : '-');
  const failed = pick.isError && pick.variables?.innings === innings && pick.variables?.ref === ref;
  const later = inningsNow !== undefined && innings > inningsNow;

  return (
    <Card aria-label={card} className="h-full animate-enter justify-between">
      <div className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="rounded-full bg-light-surface-variant px-gutter-sm py-gutter-xs text-label-sm text-light-primary">{card}</span>
          <span className="font-mono text-mono-sm text-light-primary tabular-nums">{points ? `+${points} pts` : plural(total, 'vote')}</span>
        </div>
        <h3 className="font-headline text-title-lg">{title(question)}</h3>
        <p className="text-body-sm text-light-on-surface-variant">{later && 'For the next innings. '}{hint}</p>
      </div>

      <div role="group" aria-label={title(question)} className={cn('grid gap-gutter-xs', list ? 'grid-cols-1' : 'grid-cols-3')}>
        {choices.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={mine === value} disabled={!user || !open || Boolean(mine) || pick.isPending}
            onClick={() => pick.mutate({ kind, innings, ref, choice: value })}
            className={cn('flex items-center gap-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-sm transition-colors duration-state-change enabled:hover:border-light-primary aria-pressed:border-light-primary aria-pressed:bg-light-surface-variant',
              list ? 'justify-between px-gutter-md text-left' : 'flex-col text-center')}>
            <span className="text-label-md">{label}</span>
            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{share(value)}</span>
          </button>
        ))}
      </div>

      {(failed || !user || mine || !open) && (
        <p role="status" className={cn('text-body-sm', failed ? 'text-light-error' : 'text-light-on-surface-variant')}>
          {failed ? pick.error.message
            : !user ? <Link to="/login" state={{ from: pathname }} className="text-light-primary underline">Log in to answer.</Link>
              : mine ? 'Your answer is in.' : 'Closed.'}
        </p>
      )}
    </Card>
  );
}
