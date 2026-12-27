import { cn } from '@/lib/utils';

export function Input({ className, ...props }) {
  return (
    <input
      className={cn(
        'h-11 w-full min-w-0 rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-md text-base text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary disabled:opacity-50 aria-invalid:border-light-error sm:text-body-md',
        className,
      )}
      {...props}
    />
  );
}
