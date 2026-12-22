'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, FlaskConical, Hourglass } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { unwrap } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import type { Patient } from '@/lib/types';
import { cn, fmtDate, fmtDateTime } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { CareTeamNote, PatientGate } from '../_components/patient';

export function PortalLabs() {
  return <PatientGate>{(patient) => <Labs patient={patient} />}</PatientGate>;
}

function useLabs(patientId: string) {
  return useQuery({
    queryKey: ['portal', 'labs', patientId],
    queryFn: async () => {
      const rows = unwrap(
        await getSupabase()
          .from('lab_orders')
          .select(
            'id, status, ordered_at, completed_at, test:lab_tests(name, category, unit, reference_range), results:lab_results(id, parameter, value, unit, reference_range, is_abnormal, recorded_at)',
          )
          .eq('patient_id', patientId)
          .neq('status', 'cancelled')
          .order('ordered_at', { ascending: false }),
      );
      const completed = rows
        .filter((r) => r.status === 'completed')
        .sort((a, b) => (b.completed_at ?? b.ordered_at).localeCompare(a.completed_at ?? a.ordered_at));
      return { completed, pending: rows.filter((r) => r.status !== 'completed') };
    },
  });
}

type LabOrder = NonNullable<ReturnType<typeof useLabs>['data']>['completed'][number];

function Labs({ patient }: { patient: Patient }) {
  const { data, isLoading, error } = useLabs(patient.id);
  useLiveRefresh(['lab_orders'], [['portal', 'labs']]);
  const abnormal = data?.completed.reduce((n, o) => n + o.results.filter((r) => r.is_abnormal).length, 0) ?? 0;

  return (
    <div className="animate-fade-in">
      <PageHeader title="Your lab results" description="Results of the tests your care team ordered, newest first." />
      <CareTeamNote className="mb-6">
        A result outside the reference range isn&apos;t always a problem: ranges vary with age, medicines and other factors. Your care team will explain what your results mean for
        you.
      </CareTeamNote>
      {error && <ErrorState error={error} className="mb-6" />}

      {data && (data.pending.length > 0 || abnormal > 0) && (
        <div className="mb-6 flex flex-wrap gap-3">
          {data.pending.length > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm">
              <Hourglass className="size-4 text-warning" />
              {data.pending.length} test{data.pending.length === 1 ? '' : 's'} in progress: {data.pending.map((p) => p.test?.name).filter(Boolean).join(', ')}
            </div>
          )}
          {abnormal > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger">
              <AlertTriangle className="size-4" />
              {abnormal} value{abnormal === 1 ? '' : 's'} outside the reference range
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : !data?.completed.length ? (
        <EmptyState icon={FlaskConical} title="No results yet" description="Completed test results will appear here as soon as the lab has finished them." />
      ) : (
        <div className="grid gap-4">
          {data.completed.map((o) => (
            <LabCard key={o.id} order={o} />
          ))}
        </div>
      )}
    </div>
  );
}

function LabCard({ order }: { order: LabOrder }) {
  const flagged = order.results.some((r) => r.is_abnormal);
  return (
    <Card className={cn('overflow-hidden', flagged && 'border-danger/30')}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <p className="font-medium">{order.test?.name ?? 'Lab test'}</p>
          <p className="text-xs text-muted-foreground">
            {order.test?.category ? `${order.test.category} · ` : ''}Ordered {fmtDate(order.ordered_at)} · Reported {fmtDateTime(order.completed_at)}
          </p>
        </div>
        {flagged ? <Badge tone="danger">Needs discussion</Badge> : <Badge tone="success">Within range</Badge>}
      </div>
      {order.results.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted-foreground">The lab marked this test complete. Your care team will share the report with you.</p>
      ) : (
        <Table>
          <THead>
            <tr>
              <TH className="pl-5">Measure</TH>
              <TH>Your result</TH>
              <TH className="pr-5">Reference range</TH>
            </tr>
          </THead>
          <TBody>
            {order.results.map((r) => (
              <TR key={r.id} className={cn(r.is_abnormal && 'bg-danger-soft/50 hover:bg-danger-soft/70')}>
                <TD className="pl-5 font-medium">{r.parameter}</TD>
                <TD className={cn('tabular', r.is_abnormal && 'font-semibold text-danger')}>
                  <span className="inline-flex items-center gap-1.5">
                    {r.value}
                    {(r.unit ?? order.test?.unit) && <span className="text-xs font-normal text-muted-foreground">{r.unit ?? order.test?.unit}</span>}
                    {r.is_abnormal && <Badge tone="danger">Outside range</Badge>}
                  </span>
                </TD>
                <TD className="pr-5 text-muted-foreground tabular">{r.reference_range ?? order.test?.reference_range ?? '—'}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
