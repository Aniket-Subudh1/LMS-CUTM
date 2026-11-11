'use client';

import { MoonIcon, SunIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/cn';

// Switches between DSW's dark look and its light version. The icon follows `data-theme` through CSS, so the server
// and the first paint agree whatever was saved; app/layout.tsx applies the saved choice before paint.
export function ThemeToggle({ className }: { className?: string }) {
  function toggle() {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between light and dark"
      className={cn(
        'border-foreground/12 bg-foreground/[0.04] text-foreground/75 hover:bg-foreground/[0.08] hover:text-foreground focus-visible:ring-ring/50 grid size-9 shrink-0 place-items-center rounded-full border transition-colors outline-none focus-visible:ring-[3px]',
        className,
      )}
    >
      <MoonIcon className="size-4 dark:hidden" />
      <SunIcon className="hidden size-4 dark:block" />
    </button>
  );
}
