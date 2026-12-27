import { cn } from '@/lib/utils';

export const Card = ({ className, ...props }) => (
  <article className={cn('flex flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md shadow-sm sm:p-gutter-lg', className)} {...props} />
);
export const CardTitle = ({ className, ...props }) => <h2 className={cn('font-headline text-title-lg text-light-on-surface', className)} {...props} />;
export const Accent = ({ className }) => (
  <div aria-hidden="true" className={cn('absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-light-secondary via-light-primary to-light-tertiary', className)} />
);
