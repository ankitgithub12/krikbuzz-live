import { PlayerName } from '@/components/PlayerName';
import { QueryState } from '@/components/States';
import { useSquads } from '@/hooks/queries';

export function Squads({ matchId }) {
  const query = useSquads(matchId);
  return (
    <QueryState query={query} rows={8}>
      {({ teams }) => (
        <div className="grid gap-gutter-lg sm:grid-cols-2">
          {teams.map((team) => (
            <section key={team.id} aria-label={team.name} className="flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg">{team.name}</h2>
              <ol className="flex flex-col gap-gutter-xs">
                {team.players.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-gutter-sm rounded-md bg-light-surface-container-low px-gutter-md py-gutter-sm">
                    <PlayerName id={p.id} className="text-body-md">{p.name}</PlayerName>
                    {p.canBowl && <span className="text-label-sm text-light-on-surface-variant">Bowls</span>}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </QueryState>
  );
}
