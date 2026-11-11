import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';
import { Slot } from 'radix-ui';

const badgeVariants = cva(
  // Local change from shadcn 4.21.4 (DSW, 12 Nov 2026): a pill with a monospaced uppercase label.
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 py-px font-mono text-[0.625rem] font-medium tracking-[0.06em] uppercase whitespace-nowrap transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground [a&]:hover:bg-primary/90',
        secondary: 'border-foreground/12 bg-foreground/[0.04] text-muted-foreground [a&]:hover:bg-foreground/[0.08]',
        destructive:
          'bg-destructive text-white focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40 [a&]:hover:bg-destructive/90',
        outline: 'border-foreground/12 text-foreground/80 [a&]:hover:bg-accent [a&]:hover:text-accent-foreground',
        ghost: '[a&]:hover:bg-accent [a&]:hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 [a&]:hover:underline',
        // Local change from shadcn 4.21.4: status tones for statusTone() (08 §4) are a dot and coloured text on a
        // faint tint of the same colour (DSW, 12 Nov 2026).
        success:
          'gap-1.5 border-success/30 bg-success/10 text-success before:size-1.5 before:rounded-full before:bg-current',
        warning:
          'gap-1.5 border-warning/30 bg-warning/10 text-warning before:size-1.5 before:rounded-full before:bg-current',
        danger:
          'gap-1.5 border-destructive/30 bg-destructive/10 text-destructive before:size-1.5 before:rounded-full before:bg-current',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

function Badge({
  className,
  variant = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'span';

  return (
    <Comp data-slot="badge" data-variant={variant} className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
