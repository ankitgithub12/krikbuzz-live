import { Chat } from '@/components/Chat';
import { LiveBadge } from '@/components/LiveBadge';
import { DEMO_MATCH_ID } from '@/lib/utils';
import { useMatch } from '@/stores/match';

export function ChatPage() {
  const snapshot = useMatch((s) => s.snapshot);
  const innings = snapshot?.innings;
  return (
    <div className="mx-auto flex h-[calc(100dvh-12.5rem)] min-h-96 max-w-3xl flex-col gap-4 lg:h-[calc(100dvh-8.5rem)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Fan chat</h1>
          {innings && <p className="text-muted">{innings.battingTeam.name} {innings.runs}/{innings.wickets} ({innings.overs})</p>}
        </div>
        <LiveBadge status={snapshot?.status} />
      </div>
      <Chat matchId={DEMO_MATCH_ID} className="min-h-0 flex-1" />
    </div>
  );
}
