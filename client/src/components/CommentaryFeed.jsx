import { Radio } from 'lucide-react';
import { BallChip } from '@/components/BallChip';
import { EmptyState } from '@/components/States';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useMatch } from '@/stores/match';

export function CommentaryFeed({ limit = 60 }) {
  const balls = useMatch((s) => s.balls);
  if (balls.length === 0) {
    return <EmptyState icon={Radio} title="Waiting for the next ball">Commentary appears here as each ball is bowled.</EmptyState>;
  }
  return (
    <ol aria-label="Ball-by-ball commentary, newest first" className="divide-y divide-line/50">
      {balls.slice(-limit).reverse().map((ball) => (
        <li key={ball.seq} className={cn('flex gap-4 px-4 py-3.5 sm:px-5', ball.isWicket && 'bg-wicket/8')}>
          <span className="w-9 shrink-0 pt-2.5 text-right text-sm text-muted tabular-nums">{ball.overs}</span>
          <BallChip ball={ball} />
          <div className="min-w-0">
            <p className="text-sm text-muted">{ball.bowler.name} to {ball.striker.name}</p>
            {ball.commentary ? <p className="text-pretty">{ball.commentary.text}</p> : <Skeleton className="mt-2 h-4 w-56 max-w-full" />}
          </div>
        </li>
      ))}
    </ol>
  );
}
