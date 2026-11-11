import Link from 'next/link';
import { PageIcon } from '@/components/page-icon';
import { BrandMark } from '@/components/brand-mark';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="bg-background flex min-h-dvh items-center justify-center px-4 py-16">
      <div className="surface grid w-full max-w-md justify-items-center gap-6 p-8 text-center sm:p-10">
        <BrandMark priority className="size-14" />
        <PageIcon name="missing" className="size-16" />
        <div className="grid gap-2">
          <p className="font-display text-6xl leading-none tabular-nums">404</p>
          <h1 className="font-display text-xl">Page not found</h1>
          <p className="text-muted-foreground text-sm">This page does not exist, or you do not have access to it.</p>
        </div>
        <Button asChild>
          <Link href="/home">Go to home</Link>
        </Button>
      </div>
    </main>
  );
}
