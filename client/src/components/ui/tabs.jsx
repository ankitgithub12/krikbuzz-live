import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';

export const Tabs = TabsPrimitive.Root;

export const TabsList = ({ className, ...props }) => (
  <TabsPrimitive.List className={cn('flex gap-1 overflow-x-auto border-b border-line/70 px-2 sm:px-3', className)} {...props} />
);

export const TabsTrigger = ({ className, ...props }) => (
  <TabsPrimitive.Trigger
    className={cn(
      'min-h-12 border-b-2 border-transparent px-3 text-sm font-semibold whitespace-nowrap text-muted transition-colors hover:text-ink data-[state=active]:border-pitch data-[state=active]:text-ink -outline-offset-2!',
      className,
    )}
    {...props}
  />
);

export const TabsContent = TabsPrimitive.Content;
