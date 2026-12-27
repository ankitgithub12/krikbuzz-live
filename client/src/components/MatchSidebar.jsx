import { Card, CardTitle } from '@/components/Card';
import { PlayerName } from '@/components/PlayerName';
import { QueryState } from '@/components/States';
import { useScorecard } from '@/hooks/queries';
import { cn } from '@/lib/utils';
import { useMatch } from '@/stores/match';

const SHOWN_OVERS = 6;
/** Bars are drawn against this many runs, or the best over if higher. */
const FULL_BAR = 20;

function RunsPerOver({ innings, live }) {
  const overs = innings.overSummaries.slice(-SHOWN_OVERS);
  const top = Math.max(FULL_BAR, ...overs.map((o) => o.runs));
  return (
    <Card aria-label="Runs per over" className="animate-enter">
      <header className="flex items-center justify-between gap-gutter-sm">
        <CardTitle>Runs per over</CardTitle>
        <span className="rounded-full bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm text-light-on-surface-variant tabular-nums">Extras {innings.extras.total}</span>
      </header>
      <ol className="flex flex-col gap-gutter-sm">
        {overs.map((o, i) => {
          const current = live && i === overs.length - 1;
          const quiet = o.runs <= 5;
          return (
            <li key={o.over} className="flex items-center gap-gutter-sm font-mono text-mono-sm tabular-nums">
              <span className={cn('w-12 text-light-on-surface-variant', current && 'text-light-primary')}>Ov {o.over}{current && '*'}</span>
              <div aria-hidden="true" className="h-3 flex-1 overflow-hidden rounded-full bg-light-surface-container-low">
                <div className={cn('h-full animate-grow-x rounded-full bg-gradient-to-r', current ? 'from-light-primary/40 to-light-primary/40' : quiet ? 'from-light-secondary to-light-secondary-container' : 'from-light-primary to-light-primary-container')}
                  style={{ width: `${Math.max(3, (o.runs / top) * 100)}%` }} />
              </div>
              <span className="w-6 text-right">{o.runs}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function BowlingCard({ innings, currentId }) {
  const spell = (b) => `${b.overs}-${b.maidens}-${b.runs}-${b.wickets}`;
  const bowlers = [...innings.bowlers].sort((a, b) => (b.playerId === currentId) - (a.playerId === currentId));
  return (
    <Card aria-label="Bowling figures" className="animate-enter">
      <CardTitle>{innings.bowlingTeam.name} bowling</CardTitle>
      <ul className="flex flex-col gap-gutter-sm">
        {bowlers.map((b) => {
          const now = b.playerId === currentId && !innings.isComplete;
          return (
            <li key={b.playerId} className={cn('flex items-center justify-between gap-gutter-sm rounded-md px-gutter-md py-gutter-sm',
              now ? 'border border-light-primary/25 bg-gradient-to-r from-light-surface-variant/65 to-light-surface-container-low' : 'bg-light-surface-container-low')}>
              <div className="flex flex-col">
                <PlayerName id={b.playerId} className={now ? 'font-title text-title-md' : 'text-body-md'}>{b.name}</PlayerName>
                {now && (
                  <span className="flex items-center gap-gutter-xs text-label-sm text-light-primary">
                    <span aria-hidden="true" className="live-dot size-1.5 rounded-full bg-light-primary text-light-primary" />Bowling now
                  </span>
                )}
              </div>
              <span className={cn('font-mono text-mono-sm tabular-nums', now ? 'text-light-primary' : 'text-light-on-surface-variant')}>{spell(b)}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function MatchSidebar({ matchId }) {
  const query = useScorecard(matchId);
  const snapshot = useMatch((s) => s.snapshot);
  return (
    <aside className="flex min-w-0 flex-col gap-gutter-lg lg:sticky lg:top-24 lg:col-span-4">
      <QueryState query={query} rows={5}>
        {({ innings }) => {
          const current = innings.at(-1);
          if (!current) return null;
          return (
            <>
              <RunsPerOver innings={current} live={!current.isComplete} />
              <BowlingCard innings={current} currentId={snapshot?.bowler?.playerId} />
            </>
          );
        }}
      </QueryState>
      {snapshot && (
        <Card aria-label="Match info" className="gap-gutter-sm">
          <CardTitle>Match info</CardTitle>
          {snapshot.innings && (
            <p className="text-body-sm text-light-on-surface-variant">
              {(snapshot.previousInnings ?? snapshot.innings).battingTeam.name} batted first. {snapshot.oversPerInnings} overs a side.
            </p>
          )}
          <p className="text-body-sm text-light-on-surface-variant">Venue: {snapshot.venue}</p>
        </Card>
      )}
    </aside>
  );
}
