import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      {Icon && <Icon aria-hidden="true" className="size-7 text-muted" />}
      <p className="font-semibold">{title}</p>
      {children && <p className="max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Loading, failed and loaded states for a TanStack query, handled the same way everywhere. */
export function QueryState({ query, rows = 4, children }) {
  if (query.isPending) {
    return (
      <div role="status" className="space-y-3 p-4 sm:p-5">
        <span className="sr-only">Loading</span>
        {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-9" />)}
      </div>
    );
  }
  if (query.isError) {
    return (
      <div role="alert">
        <EmptyState title="This didn't load" action={<Button variant="outline" onClick={() => query.refetch()}>Try again</Button>}>
          {query.error.message}
        </EmptyState>
      </div>
    );
  }
  return children(query.data);
}
