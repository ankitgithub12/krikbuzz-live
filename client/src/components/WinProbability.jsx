import { Card, CardTitle } from '@/components/Card';
import { useMatch } from '@/stores/match';

export function WinProbability() {
  const snapshot = useMatch((s) => s.snapshot);
  if (!snapshot?.innings) return null;
  const { teams, innings, winProbability } = snapshot;
  const first = innings.battingTeam.id === teams[0].id ? winProbability : 100 - winProbability;
  return (
    <Card aria-label="Win probability" className="animate-enter">
      <header className="flex items-center justify-between gap-gutter-sm">
        <CardTitle>Win probability</CardTitle>
        <span className="font-mono text-mono-sm text-light-primary" title="A simple estimate from the score, wickets and balls left">Live estimate</span>
      </header>
      <div className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-sm text-label-md">
          <span className="flex items-center gap-gutter-xs"><span aria-hidden="true" className="size-2.5 rounded-full bg-light-secondary" />{teams[0].name}</span>
          <span className="flex items-center gap-gutter-xs">{teams[1].name}<span aria-hidden="true" className="size-2.5 rounded-full bg-light-tertiary" /></span>
        </div>
        <div aria-hidden="true" className="flex h-3.5 w-full animate-grow-x overflow-hidden rounded-full bg-light-surface-container">
          <div className="h-full bg-gradient-to-r from-light-secondary to-light-secondary-container transition-[width]" style={{ width: `${first}%` }} />
          <div className="h-full flex-1 bg-light-tertiary" />
        </div>
        <div className="flex items-center justify-between gap-gutter-sm font-mono text-mono-md tabular-nums">
          <span className="text-light-secondary">{first}%</span>
          <span className="text-light-tertiary">{100 - first}%</span>
        </div>
      </div>
    </Card>
  );
}
