import { cn } from '@/lib/utils';
import { usePlayerModal } from '@/stores/player';

/** A player's name that opens their profile. */
export function PlayerName({ id, className, children }) {
  const open = usePlayerModal((s) => s.open);
  if (!id) return <span className={className}>{children}</span>;
  return (
    <button type="button" onClick={() => open(id)} aria-haspopup="dialog" className={cn('rounded-sm text-left hover:underline', className)}>
      {children}
    </button>
  );
}
