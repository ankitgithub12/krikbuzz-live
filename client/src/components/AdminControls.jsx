import { Pause, Play, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useSimulate } from '@/hooks/queries';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';

const OUTCOMES = { DOT: 'Dot ball', ONE: 'Single', TWO: 'Two', THREE: 'Three', FOUR: 'Four', SIX: 'Six', WICKET: 'Wicket', WIDE: 'Wide', NO_BALL: 'No-ball', BYE: 'Bye', LEG_BYE: 'Leg bye' };

/** Hidden from fans for tidiness only. The server checks the role on every request. */
export function AdminControls({ matchId }) {
  const isAdmin = useAuth((s) => s.user?.role === 'ADMIN');
  const status = useMatch((s) => s.snapshot?.status);
  const simulate = useSimulate(matchId);
  const [outcome, setOutcome] = useState('');
  if (!isAdmin || !status) return null;

  const paused = status === 'PAUSED';
  const run = (body, done) => simulate.mutate(body, { onSuccess: () => toast.success(done), onError: (e) => toast.error(e.message) });
  return (
    <section aria-labelledby="admin-title" className="panel flex flex-wrap items-center gap-3 p-4 sm:px-5">
      <h2 id="admin-title" className="mr-auto font-semibold">Simulator</h2>
      <Button variant={paused ? 'default' : 'outline'} disabled={simulate.isPending}
        onClick={() => run({ action: paused ? 'start' : 'pause' }, paused ? 'Match started' : 'Match paused')}>
        {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}{paused ? 'Start match' : 'Pause match'}
      </Button>
      <Button variant="outline" disabled={simulate.isPending}
        onClick={() => window.confirm('End this game and start a new one? Everyone watching will see it.') && run({ action: 'restart' }, 'New game started')}>
        <RotateCcw aria-hidden="true" />Restart match
      </Button>
      <label className="sr-only" htmlFor="outcome">Next delivery</label>
      <select id="outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} className="h-11 rounded-xl border border-line bg-night px-3 text-sm">
        <option value="">Random ball</option>
        {Object.entries(OUTCOMES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <Button variant="outline" disabled={simulate.isPending} onClick={() => run({ action: 'bowl', ...(outcome && { outcome }) }, 'Ball bowled')}>Bowl a ball</Button>
    </section>
  );
}
