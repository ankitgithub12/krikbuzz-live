import { useEffect, useRef } from 'react';
import { Icon } from '@/components/Layout';
import { QueryState } from '@/components/States';
import { usePlayer } from '@/hooks/queries';
import { cn, initials } from '@/lib/utils';
import { useMatch } from '@/stores/match';
import { usePlayerModal } from '@/stores/player';

const KPI = [
  ['border-t-light-outline bg-light-surface-container-low', 'text-light-on-surface'],
  ['border-t-light-secondary bg-light-surface-container-low', 'text-light-secondary'],
  ['border-t-light-tertiary bg-light-surface-container-low', 'text-light-on-surface'],
  ['border-t-light-primary bg-light-surface-variant/40', 'text-light-primary'],
];

/** The batters at the crease and the last two bowlers, for switching between profiles. */
function useInPlay() {
  const snapshot = useMatch((s) => s.snapshot);
  const balls = useMatch((s) => s.balls);
  if (!snapshot) return [];
  const bowlers = [...new Map(balls.slice().reverse().map((b) => [b.bowler.id, b.bowler])).values()].slice(0, 2);
  const people = [snapshot.striker, snapshot.nonStriker]
    .filter(Boolean)
    .map((b) => ({ id: b.playerId, name: b.name }));
  return [...people, ...bowlers];
}

function Profile({ player }) {
  const bowler = player.role === 'bowler';
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-gutter-lg">
        <div className="flex items-center gap-gutter-md">
          <div aria-hidden="true" className={cn('flex size-16 shrink-0 items-center justify-center rounded-full font-headline text-headline-md shadow-md ring-4 ring-light-surface-variant', bowler ? 'bg-light-tertiary text-light-on-tertiary' : 'bg-light-secondary text-light-on-secondary')}>
            {initials(player.name)}
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <h2 id="player-title" className="font-headline text-headline-lg">{player.name}</h2>
              <span className="inline-flex items-center gap-gutter-xs rounded-full bg-light-surface-variant px-gutter-sm py-gutter-xs text-label-sm text-light-primary">
                <span aria-hidden="true" className="live-dot size-2 rounded-full bg-light-primary text-light-primary" />{player.status}
              </span>
            </div>
            <p className="text-body-md text-light-on-surface-variant">{player.team} • {player.roleLabel}</p>
          </div>
        </div>
        <div className="flex flex-col items-end rounded-md border border-light-primary/25 bg-light-surface-variant/40 px-gutter-md py-gutter-sm">
          <span className="text-label-sm text-light-primary">Game {player.game} today</span>
          <span className="font-headline text-title-lg tabular-nums">{player.today}</span>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-gutter-md md:grid-cols-4">
        {player.kpis.map((kpi, i) => (
          <div key={kpi.label} className={cn('flex flex-col gap-gutter-xs rounded-md border border-t-2 border-light-outline-variant/60 p-gutter-md', KPI[i][0])}>
            <dt className="text-label-sm text-light-on-surface-variant">{kpi.label}</dt>
            <dd className={cn('font-display text-display-lg tabular-nums', KPI[i][1])}>{kpi.value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <h3 className="font-headline text-title-lg">Career statistics</h3>
          <span className="text-body-sm text-light-on-surface-variant">From games recorded in this match centre</span>
        </div>
        <div className="overflow-x-auto rounded-md border border-light-outline-variant/60 bg-light-surface-container-low p-gutter-md">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-light-outline-variant">
                {['Format', 'Mat', 'Inns', ...player.headers].map((h, i) => (
                  <th key={h} scope="col" className={cn('pb-gutter-xs text-label-sm whitespace-nowrap text-light-on-surface-variant', i && 'pl-gutter-sm text-right')}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {player.rows.map((row) => (
                <tr key={row[0]}>
                  <th scope="row" className="py-gutter-sm font-title text-title-md whitespace-nowrap">{row[0]}</th>
                  {row.slice(1).map((value, i) => (
                    <td key={i} className={cn('py-gutter-sm pl-gutter-sm text-right font-mono text-mono-sm whitespace-nowrap tabular-nums', i === 2 ? 'text-light-secondary' : i === 6 ? 'text-light-primary' : 'text-light-on-surface-variant')}>{value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function PlayerModal({ matchId }) {
  const { playerId, open, close } = usePlayerModal();
  const query = usePlayer(matchId, playerId);
  const tabs = useInPlay();
  const dialog = useRef(null);

  useEffect(() => {
    const el = dialog.current;
    if (playerId && !el.open) el.showModal();
    if (!playerId && el.open) el.close();
  }, [playerId]);

  return (
    <dialog ref={dialog} onClose={close} onClick={(e) => e.target === e.currentTarget && close()} aria-labelledby="player-title"
      className="m-auto w-[min(48rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface shadow-xl backdrop:bg-light-scrim/35">
      {playerId && (
        <div className="relative flex animate-enter flex-col gap-gutter-lg p-gutter-md sm:p-gutter-xl">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-light-secondary via-light-primary to-light-tertiary" />
          <div className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-md">
            <div role="group" aria-label="Switch player profile" className="flex flex-wrap items-center gap-gutter-xs">
              {tabs.map((p) => (
                <button key={p.id} type="button" aria-pressed={p.id === playerId} onClick={() => open(p.id)}
                  className={cn('rounded-full px-gutter-md py-gutter-xs text-label-md transition-colors duration-state-change', p.id === playerId ? 'bg-light-primary text-light-on-primary shadow-sm' : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container')}>
                  {p.name}
                </button>
              ))}
            </div>
            <button type="button" aria-label="Close player profile" onClick={close}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container">
              <Icon name="close" className="text-title-md" />
            </button>
          </div>

          <QueryState query={query} rows={6}>{(player) => <Profile player={player} />}</QueryState>

          <footer className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-outline-variant pt-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="text-label-md text-light-on-surface-variant">Recent form</span>
              {query.data?.form.length ? query.data.form.map((value, i) => (
                <span key={i} className="rounded-full border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm tabular-nums">{value}</span>
              )) : <span className="text-body-sm text-light-on-surface-variant">Nothing recorded yet</span>}
            </div>
            <button type="button" onClick={close} className="rounded-full border border-light-outline-variant px-gutter-lg py-gutter-sm text-label-lg hover:bg-light-surface-container-low">Back to match</button>
          </footer>
        </div>
      )}
    </dialog>
  );
}
