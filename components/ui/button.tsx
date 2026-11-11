import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';
import { Slot } from 'radix-ui';

// Local change from shadcn 4.21.4: a Phosphor duotone icon's 20% layer (`path[opacity]`) is hidden in every
// button; it reads as a smudge, white on a solid fill and grey on a white one (08 §1). Since 12 Nov 2026 (DSW): pills;
// the main button is the solid foreground colour (white on dark, black on light), the outline one a faint
// translucent fill with a hairline, as on the DSW site.
const buttonVariants = cva(
  "[&_path[opacity]]:hidden inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-[0.8125rem] font-semibold whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/88',
        destructive:
          'bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40',
        // Local change from shadcn 4.21.4: no shadow; DSW's ghost pill (08 §5.1).
        outline:
          'border border-foreground/12 bg-foreground/[0.04] text-foreground/80 hover:bg-foreground/[0.08] hover:text-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'text-foreground/75 hover:bg-foreground/[0.06] hover:text-foreground',
        link: 'text-foreground underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground',
      },
      size: {
        default: 'h-9 px-4 py-1.5 has-[>svg]:px-3.5',
        xs: "h-6 gap-1 px-2.5 text-xs has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3",
        sm: 'h-8 gap-1.5 px-3 text-xs has-[>svg]:px-2.5',
        lg: 'h-11 px-6 text-sm has-[>svg]:px-5',
        icon: 'size-9',
        'icon-xs': "size-6 [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-8',
        'icon-lg': 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
