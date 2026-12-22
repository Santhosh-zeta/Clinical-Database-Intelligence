'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, CircleDashed, Clock, Hand, Plus, Search, Stethoscope, UserCheck, XCircle } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { cn, fmtDateTime, timeAgo } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Avatar, Skeleton, Tooltip } from '@/components/ui/misc';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/clinical-badges';
import { ConfirmDialog } from '../labs/_components/confirm-dialog';
import { CompleteConsultDialog, RequestConsultDialog } from './consult-dialogs';

const CONSULT_SELECT =
  'id, specialty, priority, reason, status, findings, recommendations, created_at, completed_at, patient_id, assigned_to, patient:patients(id, full_name, mrn), requester:profiles!consults_requested_by_fkey(full_name), assignee:profiles!consults_assigned_to_fkey(full_name), admission:admissions(ward:wards(name), bed:beds(label))';

async function fetchConsults(orgId: string) {
  const sb = getSupabase();
  const [open, done] = await Promise.all([
    sb.from('consults').select(CONSULT_SELECT).eq('organization_id', orgId).in('status', ['pending', 'accepted']).order('created_at', { ascending: true }),
    sb.from('consults').select(CONSULT_SELECT).eq('organization_id', orgId).eq('status', 'completed').order('completed_at', { ascending: false }).limit(30),
  ]);
  return [...unwrap(open), ...unwrap(done)];
}
export type Consult = Awaited<ReturnType<typeof fetchConsults>>[number];

const COLUMNS = [
  { status: 'pending', label: 'Pending', icon: CircleDashed, empty: 'No requests waiting for a specialist.' },
  { status: 'accepted', label: 'Accepted', icon: UserCheck, empty: 'Nothing in review right now.' },
  { status: 'completed', label: 'Completed', icon: CheckCircle2, empty: 'Completed consults show their findings here.' },
] as const;
const PRIORITY_RANK: Record<string, number> = { emergent: 0, urgent: 1, routine: 2 };

export function ConsultsBoard() {
  const { orgId, can, user } = useOrg();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [search, setSearch] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [requesting, setRequesting] = useState(() => params.get('new') === '1');
  const [completing, setCompleting] = useState<Consult | null>(null);
  const [declining, setDeclining] = useState<Consult | null>(null);

  const consults = useQuery({ queryKey: ['consults', orgId], enabled: !!orgId, refetchInterval: 30_000, queryFn: () => fetchConsults(orgId!) });

  const specialties = useMemo(() => [...new Set((consults.data ?? []).map((c) => c.specialty))].sort(), [consults.data]);
  const columns = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = (consults.data ?? []).filter(
      (c) =>
        (!specialty || c.specialty === specialty) &&
        (!term || (c.patient?.full_name ?? '').toLowerCase().includes(term) || c.reason.toLowerCase().includes(term) || c.specialty.toLowerCase().includes(term)),
    );
    return COLUMNS.map((col) => ({
      ...col,
      items: list
        .filter((c) => c.status === col.status)
        .sort((a, b) => (col.status === 'completed' ? 0 : (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3) || a.created_at.localeCompare(b.created_at))),
    }));
  }, [consults.data, search, specialty]);

  const update = useAction(
    async ({ id, status }: { id: string; status: 'accepted' | 'declined' }) => {
      const patch = status === 'accepted' ? { status, assigned_to: user.id } : { status };
      unwrap(await getSupabase().from('consults').update(patch).eq('id', id).eq('organization_id', orgId!).select('id').single());
      return status;
    },
    {
      success: (s) => (s === 'accepted' ? 'Consult accepted and assigned to you' : 'Consult declined'),
      invalidate: [['consults'], ['dashboard'], ['patients']],
      onSuccess: () => setDeclining(null),
    },
  );

  const closeRequest = (open: boolean) => {
    setRequesting(open);
    if (!open && params.get('new')) router.replace(pathname);
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Consults"
        description="Specialist referrals across the hospital, from request to recommendation."
        actions={
          can.clinical && (
            <Button onClick={() => setRequesting(true)}>
              <Plus /> Request consult
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search patient, specialty or reason" className="pl-9" aria-label="Search consults" />
        </div>
        <Select value={specialty} onChange={(e) => setSpecialty(e.target.value)} className="sm:w-56" aria-label="Filter by specialty">
          <option value="">All specialties</option>
          {specialties.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </div>

      {consults.error && <ErrorState error={consults.error} className="mt-4" />}

      {!consults.isLoading && !consults.error && (consults.data ?? []).length === 0 ? (
        <EmptyState
          className="mt-4"
          icon={Stethoscope}
          title="No consults yet"
          description="Ask a specialist to review a patient. They can accept it here and record their findings."
          action={
            can.clinical && (
              <Button size="sm" onClick={() => setRequesting(true)}>
                <Plus /> Request consult
              </Button>
            )
          }
        />
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {columns.map((col) => (
            <section key={col.status} className="flex min-w-0 flex-col rounded-xl border border-border bg-muted/30" aria-label={`${col.label} consults`}>
              <header className="flex items-center justify-between gap-2 px-4 py-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <col.icon className="size-4 text-muted-foreground" />
                  {col.label}
                </h2>
                <span className="rounded-md bg-card px-1.5 py-0.5 text-xs font-medium tabular text-muted-foreground">{consults.isLoading ? '–' : col.items.length}</span>
              </header>
              <div className="grid gap-3 px-3 pb-3">
                {consults.isLoading ? (
                  Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-lg" />)
                ) : col.items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-xs text-muted-foreground">{search || specialty ? 'Nothing matches.' : col.empty}</p>
                ) : (
                  col.items.map((c) => (
                    <ConsultCard
                      key={c.id}
                      consult={c}
                      canAct={can.clinical}
                      mine={c.assigned_to === user.id}
                      pending={update.isPending && update.variables?.id === c.id}
                      onAccept={() => update.mutate({ id: c.id, status: 'accepted' })}
                      onDecline={() => setDeclining(c)}
                      onComplete={() => setCompleting(c)}
                    />
                  ))
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      <RequestConsultDialog open={requesting} onOpenChange={closeRequest} />
      <CompleteConsultDialog consult={completing} onClose={() => setCompleting(null)} />
      <ConfirmDialog
        open={!!declining}
        onOpenChange={(o) => !o && setDeclining(null)}
        title={`Decline ${declining?.specialty ?? ''} consult?`}
        description={`The request for ${declining?.patient?.full_name ?? 'this patient'} is closed without review. The requesting clinician can raise a new one.`}
        confirmLabel="Decline consult"
        tone="danger"
        pending={update.isPending}
        onConfirm={() => declining && update.mutate({ id: declining.id, status: 'declined' })}
      />
    </div>
  );
}

function ConsultCard({
  consult: c,
  canAct,
  mine,
  pending,
  onAccept,
  onDecline,
  onComplete,
}: {
  consult: Consult;
  canAct: boolean;
  mine: boolean;
  pending: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onComplete: () => void;
}) {
  const location = [c.admission?.ward?.name, c.admission?.bed?.label && `Bed ${c.admission.bed.label}`].filter(Boolean).join(' · ');
  return (
    <Card className={cn('p-4', c.priority === 'emergent' && c.status !== 'completed' && 'border-danger/40', c.priority === 'urgent' && c.status !== 'completed' && 'border-warning/40')}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold">{c.specialty}</p>
        <StatusBadge status={c.priority} />
      </div>
      <Link href={`/app/patients/${c.patient_id}`} className="mt-2 flex items-center gap-2 rounded-md hover:underline">
        <Avatar name={c.patient?.full_name} className="size-6 text-[10px]" />
        <span className="min-w-0 truncate text-sm font-medium">{c.patient?.full_name ?? 'Patient'}</span>
      </Link>
      <p className="mt-0.5 truncate pl-8 text-xs text-muted-foreground">
        {c.patient?.mrn}
        {location ? ` · ${location}` : ' · Outpatient'}
      </p>
      <p className="mt-3 line-clamp-3 text-sm text-foreground/90">{c.reason}</p>

      {c.status === 'completed' && (c.findings || c.recommendations) && (
        <details className="group mt-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-primary marker:text-muted-foreground">Findings & recommendations</summary>
          {c.findings && (
            <div className="mt-2">
              <p className="text-xs font-medium text-muted-foreground">Findings</p>
              <p className="whitespace-pre-line">{c.findings}</p>
            </div>
          )}
          {c.recommendations && (
            <div className="mt-2">
              <p className="text-xs font-medium text-muted-foreground">Recommendations</p>
              <p className="whitespace-pre-line">{c.recommendations}</p>
            </div>
          )}
        </details>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <Hand className="size-3" /> {c.requester?.full_name ?? 'Unknown'}
        </span>
        <Tooltip content={fmtDateTime(c.status === 'completed' ? c.completed_at : c.created_at)}>
          <span className="flex items-center gap-1">
            <Clock className="size-3" /> {timeAgo(c.status === 'completed' ? c.completed_at : c.created_at)}
          </span>
        </Tooltip>
        {c.assignee?.full_name && (
          <span className="flex items-center gap-1">
            <UserCheck className="size-3" /> {mine ? 'You' : c.assignee.full_name}
          </span>
        )}
      </div>

      {canAct && c.status !== 'completed' && (
        <div className="mt-3 flex gap-2 border-t border-border pt-3">
          {c.status === 'pending' ? (
            <Button size="sm" className="flex-1" onClick={onAccept} loading={pending}>
              <UserCheck /> Accept
            </Button>
          ) : (
            <Button size="sm" className="flex-1" onClick={onComplete}>
              <CheckCircle2 /> Complete
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={onDecline} disabled={pending}>
            <XCircle /> Decline
          </Button>
        </div>
      )}
    </Card>
  );
}
