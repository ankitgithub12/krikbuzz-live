import { cn } from '@/lib/utils';

export function Input({ className, ...props }) {
  return (
    <input
      className={cn(
        'h-11 w-full min-w-0 rounded-xl border border-line bg-night/60 px-3.5 text-base text-ink placeholder:text-muted/80 disabled:opacity-50 aria-invalid:border-wicket sm:text-sm',
        className,
      )}
      {...props}
    />
  );
}
