import { CalendarX2 } from 'lucide-react';
import { Link } from 'react-router';
import { LiveBadge } from '@/components/LiveBadge';
import { EmptyState, QueryState } from '@/components/States';
import { useMatches } from '@/hooks/queries';
import { DEMO_MATCH_ID } from '@/lib/utils';
import { useMatch } from '@/stores/match';

function MatchRow({ match }) {
  const { innings, previousInnings } = match;
  const scoreOf = (team) => [innings, previousInnings].find((i) => i?.battingTeam.id === team.id);
  return (
    <Link to={`/matches/${match.id}`} className="panel block p-5 transition-colors hover:border-pitch/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{match.venue}</p>
        <LiveBadge status={match.status} />
      </div>
      <dl className="mt-4 space-y-2">
        {match.teams.map((team) => {
          const score = scoreOf(team);
          return (
            <div key={team.id} className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-2 text-lg font-semibold"><span aria-hidden="true" className="h-5 w-1.5 rounded-full" style={{ background: team.color }} />{team.name}</dt>
              <dd>{score ? <><span className="score text-2xl">{score.runs}/{score.wickets}</span> <span className="text-sm text-muted">({score.overs})</span></> : <span className="text-sm text-muted">Yet to bat</span>}</dd>
            </div>
          );
        })}
      </dl>
    </Link>
  );
}

export function MatchesPage() {
  const query = useMatches();
  const live = useMatch((s) => s.snapshot);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Live matches</h1>
      <QueryState query={query}>
        {(matches) =>
          matches.length === 0 ? (
            <EmptyState icon={CalendarX2} title="No matches right now">Check back soon.</EmptyState>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {matches.map((m) => <MatchRow key={m.id} match={m.id === DEMO_MATCH_ID && live ? live : m} />)}
            </div>
          )
        }
      </QueryState>
    </div>
  );
}
