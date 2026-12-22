'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Eye, FlaskConical, FlaskRound, MoreHorizontal, Plus, Search, TestTube, Timer, XCircle } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import { cn, fmtDateTime, timeAgo } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/input';
import { Skeleton, Tooltip } from '@/components/ui/misc';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/clinical-badges';
import { ConfirmDialog } from './_components/confirm-dialog';
import { useNow } from './_components/use-now';
import { NewLabOrderDialog } from './new-order-dialog';
import { EnterResultsDialog, ViewResultsDialog, type LabOrderSummary } from './results-dialogs';

const ORDER_SELECT =
  'id, status, priority, clinical_notes, ordered_at, collected_at, completed_at, patient_id, test:lab_tests(id, name, category, unit, reference_range, turnaround_hours), patient:patients(id, full_name, mrn), orderer:profiles!lab_orders_ordered_by_fkey(full_name), results:lab_results(is_abnormal)';

const QUEUE = ['ordered', 'collected', 'in_progress'] as const;
const PRIORITY_RANK: Record<string, number> = { stat: 0, urgent: 1, routine: 2 };

async function fetchOrders(orgId: string, tab: 'queue' | 'completed') {
  const q = getSupabase().from('lab_orders').select(ORDER_SELECT).eq('organization_id', orgId);
  return unwrap(
    tab === 'queue'
      ? await q.in('status', [...QUEUE]).order('ordered_at', { ascending: true }).limit(500)
      : await q.eq('status', 'completed').order('completed_at', { ascending: false }).limit(150),
  );
}
type LabOrder = Awaited<ReturnType<typeof fetchOrders>>[number];

function summary(o: LabOrder): LabOrderSummary {
  return {
    id: o.id,
    patient_id: o.patient_id,
    patientName: o.patient?.full_name ?? 'Patient',
    priority: o.priority,
    status: o.status,
    ordered_at: o.ordered_at,
    collected_at: o.collected_at,
    completed_at: o.completed_at,
    clinical_notes: o.clinical_notes,
    test: o.test,
  };
}

function pastTurnaround(o: LabOrder, now: number) {
  return o.status !== 'completed' && !!o.test && now - new Date(o.ordered_at).getTime() > o.test.turnaround_hours * 3600_000;
}

export function LabsBoard() {
  const { orgId, can } = useOrg();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const now = useNow();
  const [tab, setTab] = useState<'queue' | 'completed'>('queue');
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [creating, setCreating] = useState(() => params.get('new') === '1');
  const [entering, setEntering] = useState<LabOrderSummary | null>(null);
  const [viewing, setViewing] = useState<LabOrderSummary | null>(null);
  const [cancelling, setCancelling] = useState<LabOrder | null>(null);

  useLiveRefresh(['lab_orders'], [['labs']]);

  const queue = useQuery({ queryKey: ['labs', 'orders', orgId, 'queue'], enabled: !!orgId, queryFn: () => fetchOrders(orgId!, 'queue') });
  const completed = useQuery({ queryKey: ['labs', 'orders', orgId, 'completed'], enabled: !!orgId, queryFn: () => fetchOrders(orgId!, 'completed') });
  const active = tab === 'queue' ? queue : completed;

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = (active.data ?? []).filter(
      (o) =>
        (!priority || o.priority === priority) &&
        (!term || (o.patient?.full_name ?? '').toLowerCase().includes(term) || (o.patient?.mrn ?? '').toLowerCase().includes(term) || (o.test?.name ?? '').toLowerCase().includes(term)),
    );
    return tab === 'queue' ? [...list].sort((a, b) => (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3) || a.ordered_at.localeCompare(b.ordered_at)) : list;
  }, [active.data, search, priority, tab]);

  const stats = useMemo(() => {
    const q = queue.data ?? [];
    return {
      waiting: q.length,
      stat: q.filter((o) => o.priority === 'stat').length,
      toCollect: q.filter((o) => o.status === 'ordered').length,
      overdue: q.filter((o) => pastTurnaround(o, now)).length,
      reportedToday: (completed.data ?? []).filter((o) => o.completed_at && new Date(o.completed_at).toDateString() === new Date(now).toDateString()).length,
    };
  }, [queue.data, completed.data, now]);

  const advance = useAction(
    async ({ id, status }: { id: string; status: 'collected' | 'in_progress' | 'cancelled' }) => {
      const patch = status === 'collected' ? { status, collected_at: new Date().toISOString() } : { status };
      unwrap(await getSupabase().from('lab_orders').update(patch).eq('id', id).eq('organization_id', orgId!).select('id').single());
      return status;
    },
    {
      success: (s) => (s === 'collected' ? 'Sample marked collected' : s === 'in_progress' ? 'Processing started' : 'Order cancelled'),
      invalidate: [['labs'], ['dashboard']],
      onSuccess: () => setCancelling(null),
    },
  );

  const closeCreate = (open: boolean) => {
    setCreating(open);
    if (!open && params.get('new')) router.replace(pathname);
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Labs"
        description="Track every order from collection to report. The queue updates live as samples move."
        actions={
          can.orderLabs && (
            <Button onClick={() => setCreating(true)}>
              <Plus /> New order
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard loading={queue.isLoading} label="In queue" value={stats.waiting} icon={FlaskConical} hint={`${stats.toCollect} awaiting collection`} />
        <StatCard loading={queue.isLoading} label="STAT orders" value={stats.stat} icon={AlertTriangle} tone="danger" hint="process immediately" />
        <StatCard loading={queue.isLoading} label="Past turnaround" value={stats.overdue} icon={Timer} tone="warning" hint="longer than expected" />
        <StatCard loading={completed.isLoading} label="Reported today" value={stats.reportedToday} icon={CheckCircle2} tone="success" />
      </div>

      <Card className="mt-6">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList>
              <TabsTrigger value="queue">
                <TestTube /> Queue
                {queue.data && <span className="rounded bg-muted px-1 tabular text-[10px] text-muted-foreground">{queue.data.length}</span>}
              </TabsTrigger>
              <TabsTrigger value="completed">
                <ClipboardCheck /> Completed
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search patient, MRN or test" className="pl-9" aria-label="Search lab orders" />
            </div>
            <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="sm:w-40" aria-label="Filter by priority">
              <option value="">All priorities</option>
              <option value="stat">STAT</option>
              <option value="urgent">Urgent</option>
              <option value="routine">Routine</option>
            </Select>
          </div>
        </div>

        {active.error && <ErrorState error={active.error} className="m-4" />}

        {active.isLoading ? (
          <div className="grid gap-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            className="m-4"
            icon={tab === 'queue' ? FlaskRound : ClipboardCheck}
            title={search || priority ? 'No orders match these filters' : tab === 'queue' ? 'The lab queue is clear' : 'No reported results yet'}
            description={
              search || priority
                ? 'Clear the search or choose another priority.'
                : tab === 'queue'
                  ? 'New orders land here the moment a clinician places them.'
                  : 'Completed orders and their results appear here.'
            }
            action={
              search || priority ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setPriority('');
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                can.orderLabs &&
                tab === 'queue' && (
                  <Button size="sm" onClick={() => setCreating(true)}>
                    <Plus /> New order
                  </Button>
                )
              )
            }
          />
        ) : (
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH className="pl-4">Test</TH>
                <TH>Patient</TH>
                <TH>Priority</TH>
                <TH className="hidden md:table-cell">Ordered by</TH>
                <TH>{tab === 'queue' ? 'Ordered' : 'Reported'}</TH>
                <TH>Status</TH>
                <TH className="pr-4 text-right">
                  <span className="sr-only">Actions</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((o) => {
                const overdue = pastTurnaround(o, now);
                const abnormal = o.results.filter((r) => r.is_abnormal).length;
                return (
                  <TR key={o.id} className={cn(o.priority === 'stat' && o.status !== 'completed' && 'bg-danger-soft/30')}>
                    <TD className="pl-4">
                      <p className="font-medium">{o.test?.name ?? 'Test'}</p>
                      <p className="text-xs text-muted-foreground">{o.test?.category ?? 'General'}</p>
                    </TD>
                    <TD>
                      <Link href={`/app/patients/${o.patient_id}`} className="font-medium hover:underline">
                        {o.patient?.full_name ?? 'Patient'}
                      </Link>
                      <p className="text-xs text-muted-foreground">{o.patient?.mrn}</p>
                    </TD>
                    <TD>
                      <StatusBadge status={o.priority} />
                    </TD>
                    <TD className="hidden text-muted-foreground md:table-cell">{o.orderer?.full_name ?? '—'}</TD>
                    <TD className="whitespace-nowrap">
                      <Tooltip content={fmtDateTime(tab === 'queue' ? o.ordered_at : o.completed_at)}>
                        <span className="text-sm">{timeAgo(tab === 'queue' ? o.ordered_at : o.completed_at)}</span>
                      </Tooltip>
                      {overdue && (
                        <p className="flex items-center gap-1 text-xs font-medium text-warning">
                          <Timer className="size-3" /> Past {o.test?.turnaround_hours} h turnaround
                        </p>
                      )}
                    </TD>
                    <TD>
                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge status={o.status} />
                        {o.status === 'completed' && abnormal > 0 && <Badge tone="danger">{abnormal} abnormal</Badge>}
                      </div>
                    </TD>
                    <TD className="pr-4">
                      <div className="flex items-center justify-end gap-1">
                        {o.status === 'completed' ? (
                          <Button size="sm" variant="outline" onClick={() => setViewing(summary(o))}>
                            <Eye /> View results
                          </Button>
                        ) : (
                          <>
                            {can.updateLabOrders && o.status === 'ordered' && (
                              <Button size="sm" variant="outline" loading={advance.isPending && advance.variables?.id === o.id} onClick={() => advance.mutate({ id: o.id, status: 'collected' })}>
                                Mark collected
                              </Button>
                            )}
                            {can.updateLabOrders && o.status === 'collected' && (
                              <Button size="sm" variant="outline" loading={advance.isPending && advance.variables?.id === o.id} onClick={() => advance.mutate({ id: o.id, status: 'in_progress' })}>
                                Start processing
                              </Button>
                            )}
                            {can.enterResults && (
                              <Button size="sm" onClick={() => setEntering(summary(o))}>
                                Enter results
                              </Button>
                            )}
                            {can.updateLabOrders && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon-sm" aria-label="More actions">
                                    <MoreHorizontal />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent>
                                  {o.status === 'ordered' && (
                                    <DropdownMenuItem onSelect={() => advance.mutate({ id: o.id, status: 'in_progress' })}>
                                      <FlaskConical /> Collected and processing
                                    </DropdownMenuItem>
                                  )}
                                  {o.status === 'ordered' && <DropdownMenuSeparator />}
                                  <DropdownMenuItem className="text-danger [&_svg]:text-danger" onSelect={() => setCancelling(o)}>
                                    <XCircle /> Cancel order
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </>
                        )}
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      <NewLabOrderDialog open={creating} onOpenChange={closeCreate} />
      <EnterResultsDialog order={entering} onClose={() => setEntering(null)} />
      <ViewResultsDialog order={viewing} onClose={() => setViewing(null)} />
      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={`Cancel ${cancelling?.test?.name ?? 'this order'}?`}
        description={`The order for ${cancelling?.patient?.full_name ?? 'this patient'} leaves the queue and won't be billed.`}
        confirmLabel="Cancel order"
        tone="danger"
        pending={advance.isPending}
        onConfirm={() => cancelling && advance.mutate({ id: cancelling.id, status: 'cancelled' })}
      />
    </div>
  );
}
