import { ThemeToggle } from '@/components/theme-toggle';
import { BrandMark } from '@/components/brand-mark';
import { BRAND } from '@/lib/schemas/common';

// The DSW sign-in screens (Aniket, 12 Nov 2026): the page colour under a faint grid and a soft wash of light from the
// top, the lockup and the theme switch along the top, and the form in one card with the brand gradient as its
// hairline.
export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="auth-wash relative isolate flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden="true" className="bg-grid pointer-events-none absolute inset-0 -z-10" />
      <header className="flex items-center justify-between gap-4 px-5 py-4 sm:px-10">
        <span className="flex items-center gap-3">
          <BrandMark priority className="size-8" />
          <span className="grid gap-1.5 leading-none">
            <span className="font-display text-[0.9375rem] tracking-[0.14em] uppercase">{BRAND.company}</span>
            <span className="text-muted-foreground font-mono text-[0.5625rem] tracking-[0.2em] uppercase">
              Learning Management System
            </span>
          </span>
        </span>
        <ThemeToggle />
      </header>
      <main className="motion-safe:animate-in motion-safe:fade-in-0 mx-auto flex w-full max-w-[27rem] flex-1 flex-col justify-center px-5 py-10 motion-safe:duration-700">
        <div className="brand-border rounded-3xl p-6 sm:p-8">{children}</div>
      </main>
      <p className="text-muted-foreground px-5 pb-6 text-center text-xs">© {BRAND.legal}</p>
    </div>
  );
}
