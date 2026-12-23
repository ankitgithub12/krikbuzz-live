import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-pitch text-night hover:bg-pitch/85',
        outline: 'border border-line bg-transparent text-ink hover:bg-raised',
        ghost: 'text-muted hover:bg-raised hover:text-ink',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export function Button({ className, variant, asChild = false, type = 'button', ...props }) {
  const Component = asChild ? Slot : 'button';
  return <Component {...(!asChild && { type })} className={cn(buttonVariants({ variant }), className)} {...props} />;
}
