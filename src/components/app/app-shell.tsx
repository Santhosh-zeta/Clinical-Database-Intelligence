'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTheme } from 'next-themes';
import {
  Bell, Building2, Check, ChevronsUpDown, LogOut, Menu, Moon, Plus, Search, Sun, UserRound, X,
} from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useRealtime } from '@/lib/hooks/use-realtime';
import { ROLE_LABEL } from '@/lib/types';
import { cn, timeAgo } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Avatar, Kbd } from '@/components/ui/misc';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown';
import { Logo } from './logo';
import { NAV } from './nav';
import { CommandPalette } from './command-palette';
import { SimulatorToggle } from './simulator-toggle';

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // close the mobile drawer on navigation
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 border-r border-border bg-sidebar lg:flex lg:flex-col">
        <Sidebar />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col border-r border-border bg-sidebar shadow-xl animate-fade-in">
            <button className="absolute right-3 top-4 rounded-md p-1 text-muted-foreground hover:bg-accent" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X className="size-4" />
            </button>
            <Sidebar />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setMobileOpen(true)} onSearch={() => setPaletteOpen(true)} />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}

function Sidebar() {
  const pathname = usePathname();
  const { can, orgId } = useOrg();
  const { data: openAlerts = 0 } = useOpenAlertCount(orgId);

  return (
    <>
      <div className="flex h-14 items-center px-4">
        <Link href="/app" aria-label="IntelliCare home">
          <Logo />
        </Link>
      </div>
      <div className="px-3 pb-2">
        <OrgSwitcher />
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4 scrollbar-thin">
        {NAV.map((section, i) => {
          const items = section.items.filter((it) => !it.show || it.show(can));
          if (!items.length) return null;
          return (
            <div key={i} className="mt-4 first:mt-2">
              {section.label && <p className="mb-1 px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">{section.label}</p>}
              <ul className="grid gap-0.5">
                {items.map((item) => {
                  const active = item.href === '/app' ? pathname === '/app' : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={cn(
                          'group flex h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors',
                          active ? 'bg-primary-soft font-medium text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                        )}
                      >
                        <item.icon className={cn('size-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} />
                        <span className="truncate">{item.label}</span>
                        {item.badge === 'alerts' && openAlerts > 0 && (
                          <span className="ml-auto rounded-full bg-danger px-1.5 text-[10px] font-semibold leading-4 text-white tabular">{openAlerts > 99 ? '99+' : openAlerts}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-border p-3">
        <UserMenu />
      </div>
    </>
  );
}

function useOpenAlertCount(orgId: string | null) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['alerts', 'open-count', orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { count, error } = await getSupabase()
        .from('alerts')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId!)
        .in('status', ['active', 'escalated']);
      if (error) throw error;
      return count ?? 0;
    },
  });
  useRealtime('alerts', orgId ? `organization_id=eq.${orgId}` : null, () => {
    qc.invalidateQueries({ queryKey: ['alerts'] });
  });
  return query;
}

function OrgSwitcher() {
  const { memberships, membership, switchOrg } = useOrg();
  const router = useRouter();
  const org = membership?.organizations;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex w-full items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-2 text-left shadow-xs transition hover:bg-accent">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
            <Building2 className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium leading-tight">{org?.name ?? 'No workspace'}</span>
            <span className="block truncate text-[11px] capitalize text-muted-foreground">
              {org?.plan ?? 'starter'} plan · {membership ? ROLE_LABEL[membership.role] : ''}
            </span>
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {memberships.map((m) => (
          <DropdownMenuItem
            key={m.id}
            onSelect={() => {
              switchOrg(m.organization_id);
              router.push(m.role === 'patient' ? '/portal' : '/app');
            }}
          >
            <Building2 />
            <span className="flex-1 truncate">{m.organizations?.name}</span>
            {m.id === membership?.id && <Check className="text-primary!" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push('/onboarding?new=1')}>
          <Plus /> Create workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu() {
  const { profile, user, membership } = useOrg();
  const router = useRouter();
  const qc = useQueryClient();
  const name = profile?.full_name ?? user.email;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition hover:bg-accent">
          <Avatar name={name} src={profile?.avatar_url} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium leading-tight">{name}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{membership?.title ?? (membership ? ROLE_LABEL[membership.role] : '')}</span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-56">
        <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => router.push('/app/settings?tab=profile')}>
          <UserRound /> Profile
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={async () => {
            await getSupabase().auth.signOut();
            qc.clear();
            router.replace('/login');
            router.refresh();
          }}
        >
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Topbar({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur sm:px-6 lg:px-8 no-print">
      <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={onMenu} aria-label="Open menu">
        <Menu />
      </Button>
      <button
        onClick={onSearch}
        className="flex h-9 w-full max-w-md items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-muted-foreground shadow-xs transition hover:bg-accent"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">Search patients, MRN…</span>
        <Kbd className="hidden sm:inline-flex">⌘K</Kbd>
      </button>
      <div className="ml-auto flex items-center gap-1">
        <SimulatorToggle />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Toggle theme"
          onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
        >
          <Sun className="hidden dark:block" />
          <Moon className="dark:hidden" />
        </Button>
        <Notifications />
      </div>
    </header>
  );
}

function Notifications() {
  const { user, orgId } = useOrg();
  const qc = useQueryClient();
  const router = useRouter();
  const key = useMemo(() => ['notifications', user.id, orgId], [user.id, orgId]);
  const { data = [] } = useQuery({
    queryKey: key,
    enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .eq('organization_id', orgId!)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
  });
  useRealtime('notifications', `user_id=eq.${user.id}`, () => qc.invalidateQueries({ queryKey: ['notifications'] }));
  const unread = data.filter((n) => !n.is_read).length;

  const markAll = async () => {
    await getSupabase().from('notifications').update({ is_read: true }).eq('user_id', user.id).eq('is_read', false);
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Notifications" className="relative">
          <Bell />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold text-white tabular">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="text-sm font-semibold">Notifications</p>
          {unread > 0 && (
            <button className="text-xs font-medium text-primary hover:underline" onClick={markAll}>
              Mark all read
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto scrollbar-thin">
          {data.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
          ) : (
            data.map((n) => (
              <DropdownMenuItem
                key={n.id}
                className="items-start rounded-none border-b border-border px-3 py-2.5 last:border-0"
                onSelect={async () => {
                  if (!n.is_read) {
                    await getSupabase().from('notifications').update({ is_read: true }).eq('id', n.id);
                    qc.invalidateQueries({ queryKey: ['notifications'] });
                  }
                  if (n.link) router.push(n.link);
                }}
              >
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.is_read ? 'bg-transparent' : 'bg-danger')} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{n.title}</span>
                  {n.body && <span className="line-clamp-2 block text-xs text-muted-foreground">{n.body}</span>}
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">{timeAgo(n.created_at)}</span>
                </span>
              </DropdownMenuItem>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
