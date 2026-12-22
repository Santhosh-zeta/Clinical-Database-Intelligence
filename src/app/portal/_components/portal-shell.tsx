'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from 'next-themes';
import { CalendarDays, FlaskConical, HeartPulse, Home, LogOut, Moon, Pill, Receipt, Sun } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/misc';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown';
import { Logo } from '@/components/app/logo';

export const PORTAL_NAV = [
  { href: '/portal', label: 'Overview', icon: Home },
  { href: '/portal/vitals', label: 'Vitals', icon: HeartPulse },
  { href: '/portal/medications', label: 'Medications', icon: Pill },
  { href: '/portal/labs', label: 'Lab results', icon: FlaskConical },
  { href: '/portal/appointments', label: 'Appointments', icon: CalendarDays },
  { href: '/portal/bills', label: 'Bills', icon: Receipt },
] as const;

export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { org } = useOrg();

  const isActive = (href: string) => (href === '/portal' ? pathname === '/portal' : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur no-print">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link href="/portal" aria-label="My health home" className="flex shrink-0 items-center gap-2">
            <Logo />
            <span className="hidden rounded-md bg-primary-soft px-1.5 py-0.5 text-[11px] font-medium text-primary sm:inline">Patient portal</span>
          </Link>
          <nav aria-label="Portal" className="hidden flex-1 items-center justify-center gap-1 md:flex">
            {PORTAL_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? 'page' : undefined}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm transition-colors',
                  isActive(item.href) ? 'bg-primary-soft font-medium text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
        <nav aria-label="Portal sections" className="flex gap-1 overflow-x-auto border-t border-border px-3 py-2 scrollbar-thin md:hidden">
          {PORTAL_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                isActive(item.href) ? 'border-primary/30 bg-primary-soft text-primary' : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <item.icon className="size-3.5" /> {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>

      <footer className="border-t border-border no-print">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>{org?.name ? `Your records at ${org.name}` : 'Your health records'}</span>
          <span>In an emergency, call your local emergency number. This portal is not monitored around the clock.</span>
        </div>
      </footer>
    </div>
  );
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon-sm" aria-label="Toggle theme" onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
    </Button>
  );
}

function UserMenu() {
  const { profile, user } = useOrg();
  const router = useRouter();
  const qc = useQueryClient();
  const name = profile?.full_name ?? user.email;

  async function signOut() {
    await getSupabase().auth.signOut();
    qc.clear();
    router.replace('/login');
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="rounded-full outline-none ring-offset-2 ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring/60" aria-label="Account menu">
          <Avatar name={name} src={profile?.avatar_url} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuLabel>
          <span className="block truncate text-sm font-medium text-foreground">{name}</span>
          <span className="block truncate font-normal">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
