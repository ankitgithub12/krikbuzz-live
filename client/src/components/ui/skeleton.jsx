import { cn } from '@/lib/utils';

export const Skeleton = ({ className }) => (
  <div aria-hidden="true" className={cn('animate-pulse rounded-lg bg-raised', className)} />
);
