import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { BellIcon, CalendarBlankIcon, CaretDownIcon, SignOutIcon, UserCircleIcon } from '@phosphor-icons/react/ssr';
import { logout } from '@/app/(auth)/actions';
import { AppBreadcrumb, AppNav } from '@/components/app-nav';
import { ThemeToggle } from '@/components/theme-toggle';
import { UniversityLogo } from '@/components/university-logo';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuSkeleton,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { getViewer } from '@/lib/auth/session';
import { unreadCount } from '@/lib/data/notifications';
import { formatLongDate, initials, ROLE_LABEL } from '@/lib/format';
import { ROLES } from '@/lib/schemas/common';

// DSW's header pill: a hairline and a faint translucent fill that deepens on hover.
const PILL =
  'border-foreground/12 bg-foreground/[0.04] text-foreground/80 hover:bg-foreground/[0.08] hover:text-foreground focus-visible:ring-ring/50 shrink-0 rounded-full border transition-colors outline-none focus-visible:ring-[3px]';

async function UserMenu() {
  const viewer = await getViewer();
  if (!viewer) return null;
  const unread = await unreadCount();
  const role = ROLES.find((r) => viewer.roles.includes(r));
  return (
    <>
      {/* COM-03: the unread count sits on a bell beside the user chip, inside this Suspense boundary (T6). */}
      <Link
        href="/notifications"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className={`${PILL} relative grid size-9 place-items-center`}
      >
        <BellIcon className="size-4" />
        {unread > 0 && (
          <span className="bg-destructive ring-background absolute -top-1 -right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[0.625rem] font-semibold text-white tabular-nums ring-2">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={`${PILL} data-[state=open]:bg-foreground/[0.08] flex h-9 items-center gap-2 p-1 md:pr-3`}
        >
          <Avatar className="size-7">
            <AvatarFallback className="bg-primary text-primary-foreground text-[0.6875rem] font-bold">
              {initials(viewer.name)}
            </AvatarFallback>
          </Avatar>
          <span className="sr-only max-w-44 truncate text-[0.8125rem] font-medium md:not-sr-only">{viewer.name}</span>
          <CaretDownIcon className="text-muted-foreground size-4 max-md:hidden" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="grid font-normal">
            <span className="truncate font-medium">{viewer.name}</span>
            <span className="text-muted-foreground truncate text-xs">{viewer.email}</span>
            <span className="eyebrow mt-1 truncate">{role && ROLE_LABEL[role]}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/profile">
              <UserCircleIcon />
              Profile
            </Link>
          </DropdownMenuItem>
          <form action={logout}>
            <DropdownMenuItem asChild variant="destructive">
              <button type="submit" className="w-full">
                <SignOutIcon />
                Sign out
              </button>
            </DropdownMenuItem>
          </form>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

async function Nav() {
  const viewer = await getViewer();
  return <AppNav roles={viewer?.roles ?? []} />;
}

async function Today() {
  await connection();
  return (
    <p className={`${PILL} flex h-9 items-center gap-2 px-3.5 text-[0.8125rem] font-medium max-lg:hidden`}>
      <CalendarBlankIcon className="size-4" />
      {formatLongDate(new Date())}
    </p>
  );
}

export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <SidebarProvider className="[--sidebar-width:16rem]!">
      {/* The DSW shell (Aniket, 12 Nov 2026): the sidebar is the page colour with a hairline on its right. */}
      <Sidebar collapsible="icon">
        <SidebarHeader className="px-3 pt-4 pb-0 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:pt-3">
          <Link
            href="/home"
            className="focus-visible:ring-ring/50 flex items-center gap-3 rounded-xl p-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0 focus-visible:ring-[3px] focus-visible:outline-none"
          >
            <span className="grid h-11 w-9 shrink-0 place-items-center rounded-[10px] bg-white ring-1 ring-black/5">
              <UniversityLogo priority sizes="24px" className="w-6" />
            </span>
            <span className="grid min-w-0 gap-1 leading-none group-data-[collapsible=icon]:sr-only">
              <span className="font-display text-[1.0625rem]">
                Centurion <span className="text-muted-foreground">LMS</span>
              </span>
              <span className="text-muted-foreground font-mono text-[0.5625rem] tracking-[0.12em] whitespace-nowrap uppercase">
                Learning Management System
              </span>
            </span>
          </Link>
        </SidebarHeader>
        <SidebarSeparator className="mx-4 mt-2 group-data-[collapsible=icon]:mx-2 data-[orientation=horizontal]:w-auto" />
        <SidebarContent className="pt-3">
          <Suspense
            fallback={
              <SidebarMenu className="px-3">
                <SidebarMenuSkeleton showIcon />
                <SidebarMenuSkeleton showIcon />
                <SidebarMenuSkeleton showIcon />
              </SidebarMenu>
            }
          >
            <Nav />
          </Suspense>
        </SidebarContent>
        {/* Profile and Sign out stay in view however long the menu above them is (an admin's scrolls on a laptop),
            set off from it by a rule (Aniket, 23 Oct 2026). */}
        <SidebarSeparator className="mx-4 group-data-[collapsible=icon]:mx-2 data-[orientation=horizontal]:w-auto" />
        <SidebarFooter className="p-0">
          <Suspense
            fallback={
              <SidebarMenu className="px-3 pt-2 pb-4">
                <SidebarMenuSkeleton showIcon />
                <SidebarMenuSkeleton showIcon />
              </SidebarMenu>
            }
          >
            <AppNav roles={[]} foot />
          </Suspense>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset className="bg-background">
        {/* DSW's sticky header: the page colour, translucent and blurred over what scrolls under it, on a hairline. */}
        <header className="bg-background/75 sticky top-0 z-10 flex h-16 shrink-0 items-center gap-3 border-b px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <SidebarTrigger className={`${PILL} size-9`} />
          <Suspense fallback={<Skeleton className="h-4 w-24" />}>
            <AppBreadcrumb />
          </Suspense>
          <div className="ml-auto flex items-center gap-2">
            <Suspense>
              <Today />
            </Suspense>
            <ThemeToggle />
            <Suspense fallback={<Skeleton className="h-9 w-24 rounded-full" />}>
              <UserMenu />
            </Suspense>
          </div>
        </header>
        <div className="motion-safe:animate-in motion-safe:fade-in-0 min-w-0 flex-1 px-4 py-6 motion-safe:duration-500 sm:px-6 lg:px-8 lg:py-8 xl:px-10">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
