import { initials, plural } from '@/lib/utils';
import { useMatch } from '@/stores/match';

const box = 'flex items-center justify-between gap-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm';

/** This game, the one before it and the one after. */
export function MatchTicker() {
  const snapshot = useMatch((s) => s.snapshot);
  if (!snapshot?.innings) return null;
  const { innings, previousGame, game, teams } = snapshot;
  return (
    <section aria-label="Featured matches" className="grid animate-enter grid-cols-1 gap-gutter-md md:grid-cols-3">
      <div className={`${box} border-2 border-light-primary! bg-gradient-to-br from-light-surface-container-lowest to-light-surface-variant/45 shadow-sm`}>
        <div className="flex flex-col gap-gutter-xs">
          <span className="flex items-center gap-gutter-xs text-label-sm text-light-primary">
            <span aria-hidden="true" className="live-dot size-2 rounded-full bg-light-primary text-light-primary" />
            {snapshot.status === 'PAUSED' ? 'PAUSED' : 'LIVE'} • Game {game}
          </span>
          <span className="font-title text-title-md">{initials(innings.battingTeam.name)} {innings.runs}/{innings.wickets} ({innings.overs}) v {initials(innings.bowlingTeam.name)}</span>
        </div>
        <span className="rounded-full bg-light-surface-variant/80 px-gutter-sm py-gutter-xs font-mono text-mono-sm whitespace-nowrap text-light-primary tabular-nums">CRR {innings.runRate.toFixed(2)}</span>
      </div>

      <div className={box}>
        <div className="flex flex-col gap-gutter-xs">
          <span className="text-label-sm text-light-secondary">UPCOMING • Game {game + 1}</span>
          <span className="text-body-md">{teams[0].name} v {teams[1].name}</span>
        </div>
        <span className="font-mono text-mono-sm whitespace-nowrap text-light-secondary">Up next</span>
      </div>

      <div className={box}>
        <div className="flex flex-col gap-gutter-xs">
          <span className="text-label-sm text-light-tertiary">{previousGame ? `RESULT • Game ${previousGame.game}` : 'RESULT'}</span>
          <span className="text-body-md">{previousGame?.result ?? 'No game has finished yet'}</span>
        </div>
        {previousGame && <span aria-label={`${previousGame.runs} runs for ${plural(previousGame.wickets, 'wicket')}`} className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{previousGame.runs}/{previousGame.wickets}</span>}
      </div>
    </section>
  );
}
