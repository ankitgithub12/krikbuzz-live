import { cn } from '@/lib/utils';
import { useMatch } from '@/stores/match';

export function LiveBadge({ status }) {
  const connection = useMatch((s) => s.connection);
  const [text, tone] =
    connection === 'reconnecting' ? ['Reconnecting', 'text-light-tertiary']
    : connection === 'connecting' ? ['Connecting', 'text-light-on-surface-variant']
    : status === 'PAUSED' ? ['Paused', 'text-light-tertiary']
    : ['Live', 'text-light-primary'];
  return (
    <span role="status" className={cn('inline-flex items-center gap-gutter-xs rounded-full bg-light-surface-variant px-gutter-md py-gutter-xs text-label-sm', tone)}>
      <span aria-hidden="true" className={cn('size-2 rounded-full bg-current', text === 'Live' && 'live-dot')} />
      {text}
    </span>
  );
}
