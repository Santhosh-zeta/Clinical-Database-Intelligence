'use client';

import { useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, PenLine, Trash2 } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useWards, unwrap } from '@/lib/queries';
import type { Json } from '@/lib/supabase/database.types';
import { fmtDate, fmtDateTime, timeAgo } from '@/lib/utils';
import { format, isToday, isYesterday } from 'date-fns';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/input';
import { Avatar, Skeleton, Tooltip } from '@/components/ui/misc';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { ConfirmDialog } from '../labs/_components/confirm-dialog';
import { WriteHandoverDialog } from './write-handover-dialog';
import { SHIFT_META } from './shifts';

type PatientUpdate = { patient: string; update: string };

function parseUpdates(value: Json): PatientUpdate[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) =>
    v && typeof v === 'object' && !Array.isArray(v) && typeof v.patient === 'string' && typeof v.update === 'string' ? [{ patient: v.patient, update: v.update }] : [],
  );
}

function dayLabel(ts: string) {
  const d = new Date(ts);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'EEEE, dd MMM yyyy');
}

async function fetchHandovers(orgId: string, wardId: string) {
  let q = getSupabase()
    .from('handovers')
    .select('id, shift, summary, patient_updates, created_at, author_id, ward:wards(id, name), author:profiles!handovers_author_id_fkey(full_name, avatar_url)')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(60);
  if (wardId) q = q.eq('ward_id', wardId);
  return unwrap(await q);
}
type Handover = Awaited<ReturnType<typeof fetchHandovers>>[number];

export function HandoversFeed() {
  const { orgId, can, user } = useOrg();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const wards = useWards();
  const [wardId, setWardId] = useState('');
  const [writing, setWriting] = useState(() => params.get('new') === '1');
  const [deleting, setDeleting] = useState<Handover | null>(null);

  const handovers = useQuery({ queryKey: ['handovers', orgId, wardId], enabled: !!orgId, queryFn: () => fetchHandovers(orgId!, wardId) });

  const days = useMemo(() => {
    const map = new Map<string, Handover[]>();
    for (const h of handovers.data ?? []) {
      const key = fmtDate(h.created_at, 'yyyy-MM-dd');
      map.set(key, [...(map.get(key) ?? []), h]);
    }
    return [...map.entries()];
  }, [handovers.data]);

  const remove = useAction(
    async (id: string) => {
      unwrap(await getSupabase().from('handovers').delete().eq('id', id).eq('organization_id', orgId!).select('id'));
    },
    { success: 'Handover deleted', invalidate: [['handovers']], onSuccess: () => setDeleting(null) },
  );

  const closeWrite = (open: boolean) => {
    setWriting(open);
    if (!open && params.get('new')) router.replace(pathname);
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Shift handover"
        description="What the next team needs to know, ward by ward and patient by patient."
        actions={
          can.clinical && (
            <Button onClick={() => setWriting(true)}>
              <PenLine /> Write handover
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Select value={wardId} onChange={(e) => setWardId(e.target.value)} className="sm:w-64" aria-label="Filter by ward">
          <option value="">All wards</option>
          {wards.data?.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </Select>
        {handovers.data && handovers.data.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Latest {timeAgo(handovers.data[0].created_at)} · showing {handovers.data.length}
          </p>
        )}
      </div>

      {handovers.error && <ErrorState error={handovers.error} className="mt-4" />}

      <div className="mt-6">
        {handovers.isLoading ? (
          <div className="grid gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-44 rounded-xl" />
            ))}
          </div>
        ) : days.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={wardId ? 'No handovers for this ward yet' : 'No handovers yet'}
            description="Write the first handover at the end of your shift. Updates for each inpatient on the ward are prefilled for you."
            action={
              can.clinical && (
                <Button size="sm" onClick={() => setWriting(true)}>
                  <PenLine /> Write handover
                </Button>
              )
            }
          />
        ) : (
          <ol className="grid gap-8">
            {days.map(([day, items]) => (
              <li key={day}>
                <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">{dayLabel(items[0].created_at)}</h2>
                <ol className="relative grid gap-4 border-l border-border pl-6">
                  {items.map((h) => (
                    <HandoverCard key={h.id} handover={h} canDelete={h.author_id === user.id || can.isAdmin} onDelete={() => setDeleting(h)} />
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        )}
      </div>

      <WriteHandoverDialog open={writing} onOpenChange={closeWrite} defaultWardId={wardId} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this handover?"
        description="It is removed for everyone on the ward. This can't be undone."
        confirmLabel="Delete handover"
        tone="danger"
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </div>
  );
}

function HandoverCard({ handover: h, canDelete, onDelete }: { handover: Handover; canDelete: boolean; onDelete: () => void }) {
  const shift = SHIFT_META[h.shift as keyof typeof SHIFT_META] ?? SHIFT_META.morning;
  const updates = parseUpdates(h.patient_updates);
  return (
    <li className="relative">
      <span className="absolute -left-[33px] top-4 flex size-5 items-center justify-center rounded-full border-2 border-background bg-card ring-1 ring-border">
        <shift.icon className="size-3 text-muted-foreground" />
      </span>
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={h.author?.full_name} src={h.author?.avatar_url} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{h.author?.full_name ?? 'Unknown author'}</p>
              <Tooltip content={fmtDateTime(h.created_at)}>
                <p className="text-xs text-muted-foreground">{timeAgo(h.created_at)}</p>
              </Tooltip>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={shift.tone}>
              <shift.icon /> {shift.label} shift
            </Badge>
            <Badge>{h.ward?.name ?? 'All wards'}</Badge>
            {canDelete && (
              <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label="Delete handover">
                <Trash2 />
              </Button>
            )}
          </div>
        </div>
        <p className="mt-4 whitespace-pre-line text-sm leading-relaxed">{h.summary}</p>
        {updates.length > 0 && (
          <ul className="mt-4 grid gap-2 rounded-lg border border-border bg-muted/30 p-3">
            {updates.map((u, i) => (
              <li key={i} className="grid gap-0.5 text-sm sm:grid-cols-[minmax(0,180px)_1fr] sm:gap-3">
                <span className="truncate font-medium">{u.patient}</span>
                <span className="text-muted-foreground">{u.update}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </li>
  );
}
