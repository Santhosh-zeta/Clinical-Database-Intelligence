'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, BellPlus, CheckCircle2, Eye, Filter, Siren, Timer } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useDashboardStats, unwrap } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { AlertCard } from './_components/alert-card';
import { RaiseAlertDialog } from './_components/raise-alert-dialog';
import { useAcknowledgedCount, useAlertList, useFocusedAlert, type AlertFilters, type StatusFilter } from './_components/data';

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'all', label: 'All' },
];

export function AlertsCentre() {
  const { can, orgId } = useOrg();
  const focus = useSearchParams().get('focus');

  const [filters, setFilters] = useState<AlertFilters>({ status: focus ? 'all' : 'open', severity: '', type: '' });
  const [raiseOpen, setRaiseOpen] = useState(false);

  const stats = useDashboardStats();
  const acknowledged = useAcknowledgedCount();
  const list = useAlertList(filters);
  const focused = useFocusedAlert(focus);
  useLiveRefresh(['alerts'], [['alerts'], ['dashboard']], 1200);

  const alerts = useMemo(() => {
    const rows = list.data ?? [];
    const f = focused.data;
    // Keep a deep-linked alert visible even if it is older than the current page of results.
    if (f && !rows.some((r) => r.id === f.id)) return [f, ...rows];
    return rows;
  }, [list.data, focused.data]);

  // Scroll a deep-linked alert into view once it has rendered.
  const scrolledTo = useRef<string | null>(null);
  useEffect(() => {
    if (!focus || scrolledTo.current === focus || !alerts.some((a) => a.id === focus)) return;
    scrolledTo.current = focus;
    requestAnimationFrame(() => document.getElementById(`alert-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }, [focus, alerts]);

  const escalate = useAction(async () => unwrap(await getSupabase().rpc('escalate_overdue_alerts', { p_org: orgId! })), {
    success: (n) => (n ? `${n} overdue alert${n === 1 ? '' : 's'} escalated to critical` : 'Nothing overdue — every open alert is within its response window'),
    invalidate: [['alerts'], ['dashboard']],
  });

  const s = stats.data;
  const filtered = filters.severity !== '' || filters.type !== '';

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Alerts centre"
        description="Early-warning, threshold and trend alerts from the vitals pipeline, plus concerns raised by staff."
        actions={
          can.clinical && (
            <>
              <Button variant="outline" loading={escalate.isPending} onClick={() => escalate.mutate(undefined)}>
                <Siren /> Escalate overdue
              </Button>
              <Button onClick={() => setRaiseOpen(true)}>
                <BellPlus /> Raise alert
              </Button>
            </>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard loading={!s} label="Open" value={s?.alerts_open} icon={AlertTriangle} tone="danger" hint="active or escalated" />
        <StatCard loading={!s} label="Critical" value={s?.alerts_critical} icon={Siren} tone="danger" hint="open, critical severity" />
        <StatCard loading={acknowledged.isLoading} label="Acknowledged" value={acknowledged.data} icon={Eye} tone="warning" hint="awaiting resolution" />
        <StatCard
          loading={!s}
          label="Time to acknowledge"
          value={s?.mean_ack_minutes != null ? `${s.mean_ack_minutes} min` : '—'}
          icon={Timer}
          tone="info"
          hint="mean, last 7 days"
        />
      </div>

      <div className="mb-4 mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={filters.status} onValueChange={(v) => setFilters((f) => ({ ...f, status: v as StatusFilter }))}>
          <TabsList>
            {STATUS_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-2">
          <Filter className="hidden size-4 text-muted-foreground sm:block" />
          <Select
            aria-label="Filter by severity"
            value={filters.severity}
            onChange={(e) => setFilters((f) => ({ ...f, severity: e.target.value as AlertFilters['severity'] }))}
            className="sm:w-40"
          >
            <option value="">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
          <Select
            aria-label="Filter by type"
            value={filters.type}
            onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value as AlertFilters['type'] }))}
            className="sm:w-40"
          >
            <option value="">All types</option>
            <option value="EWS">NEWS2 (EWS)</option>
            <option value="THRESHOLD">Threshold</option>
            <option value="TREND">Trend</option>
            <option value="MANUAL">Manual</option>
          </Select>
        </div>
      </div>

      {list.error && <ErrorState error={list.error} className="mb-4" />}

      {list.isLoading ? (
        <div className="grid gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      ) : !alerts.length ? (
        filtered ? (
          <EmptyState
            icon={Filter}
            title="No alerts match these filters"
            action={
              <Button size="sm" variant="outline" onClick={() => setFilters((f) => ({ ...f, severity: '', type: '' }))}>
                Clear filters
              </Button>
            }
          />
        ) : filters.status === 'open' ? (
          <EmptyState
            icon={CheckCircle2}
            title="All clear"
            description="No open alerts. New early-warning and threshold alerts appear here the moment they fire."
            action={
              can.clinical && (
                <Button size="sm" variant="outline" onClick={() => setRaiseOpen(true)}>
                  <BellPlus /> Raise an alert
                </Button>
              )
            }
          />
        ) : (
          <EmptyState icon={AlertTriangle} title="Nothing here yet" description="Alerts in this state will be listed here." />
        )
      ) : (
        <div className="grid gap-3">
          {alerts.map((a) => (
            <AlertCard key={a.id} alert={a} focused={a.id === focus} />
          ))}
          {list.data?.length === 200 && <p className="py-2 text-center text-xs text-muted-foreground">Showing the 200 most relevant alerts. Narrow the filters to see older ones.</p>}
        </div>
      )}

      {can.clinical && <RaiseAlertDialog open={raiseOpen} onOpenChange={setRaiseOpen} />}
    </div>
  );
}
