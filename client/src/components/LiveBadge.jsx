import { cn } from '@/lib/utils';
import { useMatch } from '@/stores/match';

export function LiveBadge({ status }) {
  const connection = useMatch((s) => s.connection);
  const state =
    connection === 'reconnecting'
      ? { text: 'Reconnecting', dot: 'bg-extra', box: 'text-extra border-extra/40' }
      : connection === 'connecting'
        ? { text: 'Connecting', dot: 'bg-muted', box: 'text-muted border-line' }
        : status === 'PAUSED'
          ? { text: 'Paused', dot: 'bg-extra', box: 'text-extra border-extra/40' }
          : { text: 'Live', dot: 'bg-pitch animate-live', box: 'text-pitch border-pitch/40' };
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-bold', state.box)}>
      <span aria-hidden="true" className={cn('size-2 rounded-full', state.dot)} />
      {state.text}
    </span>
  );
}
