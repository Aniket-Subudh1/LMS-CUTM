import * as React from 'react';
import { cn } from '@/lib/cn';

// Local change from shadcn 4.21.4: no shadow; DSW's field, a faint fill with 12 px corners (08 §5.1).
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 bg-foreground/[0.04] focus-visible:bg-foreground/[0.07] flex field-sizing-content min-h-16 w-full rounded-xl border px-3.5 py-2.5 text-base transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
