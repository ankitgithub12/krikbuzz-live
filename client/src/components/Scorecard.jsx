import { ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { PlayerName } from '@/components/PlayerName';
import { EmptyState, QueryState } from '@/components/States';
import { useScorecard } from '@/hooks/queries';
import { cn, plural } from '@/lib/utils';

const cell = 'px-2 py-2.5 text-right tabular-nums';
const Th = ({ children, label }) => (
  <th scope="col" className={cn(cell, 'font-medium text-muted')}>{label ? <abbr title={label} className="no-underline">{children}</abbr> : children}</th>
);

function InningsCard({ innings }) {
  const { extras } = innings;
  return (
    <div className="space-y-6 p-4 sm:p-5">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{innings.battingTeam.name} batting</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2.5 pr-2 text-left font-medium text-muted">Batter</th>
              <Th label="Runs">R</Th><Th label="Balls">B</Th><Th label="Fours">4s</Th><Th label="Sixes">6s</Th><Th label="Strike rate">SR</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/50">
            {innings.batters.map((b) => (
              <tr key={b.playerId}>
                <th scope="row" className="min-w-40 py-2.5 pr-2 text-left font-medium">
                  <PlayerName id={b.playerId}>{b.name}</PlayerName>
                  <span className={cn('block text-xs font-normal', b.isOut ? 'text-muted' : 'text-pitch')}>{b.dismissal ?? 'not out'}</span>
                </th>
                <td className={cn(cell, 'font-bold')}>{b.runs}</td><td className={cell}>{b.balls}</td><td className={cell}>{b.fours}</td><td className={cell}>{b.sixes}</td>
                <td className={cn(cell, 'text-muted')}>{b.strikeRate.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted">
        <span className="font-semibold text-ink">Extras {extras.total}</span> ({plural(extras.wides, 'wide')}, {plural(extras.noBalls, 'no-ball')}, {plural(extras.byes, 'bye')}, {plural(extras.legByes, 'leg bye')})
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{innings.bowlingTeam.name} bowling</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2.5 pr-2 text-left font-medium text-muted">Bowler</th>
              <Th label="Overs">O</Th><Th label="Maidens">M</Th><Th label="Runs">R</Th><Th label="Wickets">W</Th><Th label="Economy">Econ</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/50">
            {innings.bowlers.map((b) => (
              <tr key={b.playerId}>
                <th scope="row" className="min-w-40 py-2.5 pr-2 text-left font-medium"><PlayerName id={b.playerId}>{b.name}</PlayerName></th>
                <td className={cell}>{b.overs}</td><td className={cell}>{b.maidens}</td><td className={cell}>{b.runs}</td>
                <td className={cn(cell, 'font-bold')}>{b.wickets}</td><td className={cn(cell, 'text-muted')}>{b.economy.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {innings.fallOfWickets.length > 0 && (
        <div className="text-sm">
          <h3 className="font-semibold">Fall of wickets</h3>
          <p className="mt-1 text-pretty text-muted">
            {innings.fallOfWickets.map((w) => `${w.runs}/${w.wicket} ${w.name} (${w.overs})`).join(', ')}
          </p>
        </div>
      )}
    </div>
  );
}

export function Scorecard({ matchId }) {
  const query = useScorecard(matchId);
  const [picked, setPicked] = useState(null);
  return (
    <QueryState query={query} rows={8}>
      {({ innings }) => {
        if (innings.length === 0) return <EmptyState icon={ClipboardList} title="No scorecard yet">It fills in from the first ball.</EmptyState>;
        const shown = innings.find((i) => i.number === picked) ?? innings.at(-1);
        return (
          <>
            {innings.length > 1 && (
              <div role="group" aria-label="Choose innings" className="flex flex-wrap gap-2 px-4 pt-4 sm:px-5">
                {innings.map((i) => (
                  <button key={i.number} type="button" aria-pressed={i === shown} onClick={() => setPicked(i.number)}
                    className="min-h-11 rounded-xl border border-line px-3 text-sm font-semibold text-muted aria-pressed:border-pitch aria-pressed:text-ink">
                    {i.battingTeam.name} {i.runs}/{i.wickets}
                  </button>
                ))}
              </div>
            )}
            <InningsCard innings={shown} />
          </>
        );
      }}
    </QueryState>
  );
}
