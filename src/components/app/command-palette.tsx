'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Dialog as D } from 'radix-ui';
import { CornerDownLeft, Search, UserRound } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { age, cn } from '@/lib/utils';
import { NAV } from './nav';

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { orgId, can } = useOrg();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 150);
    return () => clearTimeout(t);
  }, [q]);

  const { data: patients = [] } = useQuery({
    queryKey: ['palette', orgId, debounced],
    enabled: open && !!orgId && debounced.length > 0,
    queryFn: async () => {
      const term = debounced.replace(/[%,()]/g, ' ');
      const { data, error } = await getSupabase()
        .from('patients')
        .select('id, full_name, mrn, date_of_birth, gender')
        .eq('organization_id', orgId!)
        .or(`full_name.ilike.%${term}%,mrn.ilike.%${term}%`)
        .order('full_name')
        .limit(8);
      if (error) throw error;
      return data;
    },
  });

  const pages = NAV.flatMap((s) => s.items)
    .filter((i) => !i.show || i.show(can))
    .filter((i) => !debounced || i.label.toLowerCase().includes(debounced.toLowerCase()));

  const results = [
    ...patients.map((p) => ({ key: p.id, label: p.full_name, hint: `${p.mrn} · ${age(p.date_of_birth)}y ${p.gender[0].toUpperCase()}`, href: `/app/patients/${p.id}`, icon: UserRound })),
    ...pages.map((p) => ({ key: p.href, label: p.label, hint: 'Go to page', href: p.href, icon: p.icon })),
  ];

  const go = (href: string) => {
    onOpenChange(false);
    setQ('');
    router.push(href);
  };

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <D.Content className="fixed left-1/2 top-[15vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-card shadow-2xl animate-fade-in">
          <D.Title className="sr-only">Search</D.Title>
          <D.Description className="sr-only">Search patients and pages</D.Description>
          <div className="flex items-center gap-2 border-b border-border px-4">
            <Search className="size-4 text-muted-foreground" />
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setIndex((i) => Math.min(i + 1, results.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setIndex((i) => Math.max(i - 1, 0));
                } else if (e.key === 'Enter' && results[index]) {
                  go(results[index].href);
                }
              }}
              placeholder="Search patients by name or MRN, or jump to a page…"
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul className="max-h-80 overflow-y-auto p-2 scrollbar-thin">
            {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No matches</li>}
            {results.map((r, i) => (
              <li key={r.key}>
                <button
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => go(r.href)}
                  className={cn('flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm', i === index && 'bg-accent')}
                >
                  <r.icon className="size-4 text-muted-foreground" />
                  <span className="flex-1 truncate font-medium">{r.label}</span>
                  <span className="text-xs text-muted-foreground">{r.hint}</span>
                  {i === index && <CornerDownLeft className="size-3.5 text-muted-foreground" />}
                </button>
              </li>
            ))}
          </ul>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
