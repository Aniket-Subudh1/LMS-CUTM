import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

// Tones picked from the course code, so a course without a picture keeps one look on every page (17 Oct 2026). Since
// 12 Nov 2026 (DSW) each is a near-black tile lit from a corner by one colour of the brand gradient, in both themes.
const TONES = [
  {
    cover: 'bg-neutral-950 text-white [--cover-glow:radial-gradient(90%_130%_at_0%_100%,rgb(180_120_255/0.5),transparent_65%)]',
    chip: 'bg-foreground/[0.06] text-foreground',
  },
  {
    cover: 'bg-neutral-950 text-white [--cover-glow:radial-gradient(90%_130%_at_0%_100%,rgb(100_180_255/0.45),transparent_65%)]',
    chip: 'bg-foreground/[0.06] text-foreground',
  },
  {
    cover: 'bg-neutral-950 text-white [--cover-glow:radial-gradient(90%_130%_at_0%_100%,rgb(255_180_100/0.4),transparent_65%)]',
    chip: 'bg-foreground/[0.06] text-foreground',
  },
];

export function coverTone(code: string) {
  return TONES[[...code].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % TONES.length];
}

// A class's cover (M03b): the teacher's picture when there is one (offering-cover, through /api/files), else the
// code's tone under a dot grid with the code's digits large and faint. Course cards and the workspace header use it.
export function CourseCover({
  code,
  coverKey,
  className,
  children,
}: {
  code: string;
  coverKey: string | null;
  className?: string;
  children?: ReactNode;
}) {
  if (coverKey) {
    return (
      <span className={cn('relative flex flex-col justify-end overflow-hidden text-white', className)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a redirect to storage; next/image would proxy the bytes */}
        <img src={`/api/files/${coverKey}`} alt="" className="absolute inset-0 size-full object-cover" />
        <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-black/75 to-transparent" />
        {children}
      </span>
    );
  }
  return (
    <span
      className={cn('cover-dots relative flex flex-col justify-end overflow-hidden', coverTone(code).cover, className)}
    >
      <span
        aria-hidden="true"
        className="font-display absolute -top-[0.15em] -right-[0.08em] text-[6rem] leading-none opacity-10"
      >
        {code.replace(/^\D+/, '')}
      </span>
      {children}
    </span>
  );
}
