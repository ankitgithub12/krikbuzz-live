import { Radio } from 'lucide-react';
import { Fragment, useState } from 'react';
import { BallChip } from '@/components/BallChip';
import { PlayerName } from '@/components/PlayerName';
import { EmptyState } from '@/components/States';
import { Skeleton } from '@/components/ui/skeleton';
import { useScorecard } from '@/hooks/queries';
import { cn, initials, plural } from '@/lib/utils';
import { useMatch } from '@/stores/match';

const FILTERS = {
  all: ['All', () => true],
  boundary: ['Boundaries', (b) => !b.isWicket && (b.runs === 4 || b.runs === 6)],
  dot: ['Dots', (b) => !b.isWicket && b.totalRuns === 0],
};

export function useBallFilter() {
  const [filter, setFilter] = useState('all');
  const buttons = (
    <div role="group" aria-label="Filter commentary" className="flex items-center gap-gutter-xs">
      {Object.entries(FILTERS).map(([key, [label]]) => (
        <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
          className="rounded-full bg-light-surface-container-low px-gutter-sm py-gutter-xs text-label-sm text-light-on-surface-variant transition-colors duration-state-change hover:text-light-on-surface aria-pressed:bg-light-surface-variant aria-pressed:text-light-primary">
          {label}
        </button>
      ))}
    </div>
  );
  return [FILTERS[filter][1], buttons];
}

/** The score at the end of an over, taken from the server's scorecard. */
function OverBanner({ summary, team }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-md border border-light-primary/20 bg-gradient-to-r from-light-surface-variant/65 to-light-surface-container-low px-gutter-md py-gutter-sm">
      <span className="text-label-md text-light-primary tabular-nums">End of Over {summary.over} • {plural(summary.runs, 'run')}</span>
      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
        {initials(team)} {summary.end.runs}/{summary.end.wickets} • {summary.end.batters.map((b) => `${b.name.split(' ')[0]} ${b.runs}(${b.balls})`).join(', ')}
      </span>
    </li>
  );
}

function Row({ ball }) {
  const six = !ball.isWicket && ball.runs === 6;
  const four = !ball.isWicket && ball.runs === 4;
  return (
    <li className={cn('flex items-start gap-gutter-md border-b border-light-outline-variant py-gutter-sm',
      four && 'rounded-r-md border-l-4 border-l-light-secondary bg-light-surface-container-low/40 pl-gutter-sm',
      six && 'rounded-r-md border-l-4 border-l-light-primary bg-light-surface-variant/35 pl-gutter-sm',
      ball.isWicket && 'rounded-r-md border-l-4 border-l-light-error bg-light-error/5 pl-gutter-sm')}>
      <span className="w-10 shrink-0 pt-gutter-xs font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{ball.overs}</span>
      <BallChip ball={ball} className="size-8" />
      <div className="flex min-w-0 flex-col gap-gutter-xs">
        <span className={cn('text-label-md text-light-on-surface-variant', four && 'text-light-secondary', six && 'text-light-primary')}>
          <PlayerName id={ball.bowler.id}>{ball.bowler.name}</PlayerName> to <PlayerName id={ball.striker.id}>{ball.striker.name}</PlayerName>
        </span>
        {ball.commentary
          ? <p className="max-w-prose text-body-md text-pretty">{ball.commentary.text}</p>
          : <Skeleton className="h-4 w-56 max-w-full" />}
      </div>
    </li>
  );
}

/** Newest first, with a summary wherever an over ended. */
export function CommentaryFeed({ matchId, limit = 60, match = FILTERS.all[1], banners = false }) {
  const balls = useMatch((s) => s.balls);
  const innings = useScorecard(matchId).data?.innings;
  const shown = balls.slice(-limit).filter(match).reverse();
  if (balls.length === 0) {
    return <EmptyState icon={Radio} title="Waiting for the next ball">Commentary appears here as each ball is bowled.</EmptyState>;
  }
  if (shown.length === 0) return <p className="py-gutter-md text-body-md text-light-on-surface-variant">No balls like that yet.</p>;

  const overEnd = (ball, index) => {
    const newer = shown[index - 1];
    if (!banners || !newer || (newer.innings === ball.innings && newer.over === ball.over)) return null;
    const card = innings?.find((i) => i.number === ball.innings);
    const summary = card?.overSummaries.find((o) => o.over === ball.over);
    return summary ? <OverBanner summary={summary} team={card.battingTeam.name} /> : null;
  };

  return (
    <ol aria-label="Ball-by-ball commentary, newest first" className="flex flex-col gap-gutter-sm">
      {shown.map((ball, i) => (
        <Fragment key={ball.seq}>
          {overEnd(ball, i)}
          <Row ball={ball} />
        </Fragment>
      ))}
    </ol>
  );
}
