import Image from 'next/image';
import markBlack from '@/public/brand/mark-black.png';
import markWhite from '@/public/brand/mark-white.png';
import { cn } from '@/lib/cn';

// Devsomeware's mark (M13), from the DSW site: white on the dark theme, black on the light one. The words beside it
// are the accessible name, so the picture is decorative.
export function BrandMark({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    <span className={cn('relative inline-grid shrink-0 place-items-center', className)}>
      <Image
        src={markWhite}
        alt=""
        sizes="48px"
        loading={priority ? 'eager' : 'lazy'}
        className="hidden size-full object-contain dark:block"
      />
      <Image
        src={markBlack}
        alt=""
        sizes="48px"
        loading={priority ? 'eager' : 'lazy'}
        className="size-full object-contain dark:hidden"
      />
    </span>
  );
}
