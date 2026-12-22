'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { cn, fmtDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/clinical-badges';
import { outOfRange, templateFor, type ResultRow } from './result-templates';

export type LabOrderSummary = {
  id: string;
  patient_id: string;
  patientName: string;
  priority: string;
  status: string;
  ordered_at: string;
  collected_at: string | null;
  completed_at: string | null;
  clinical_notes: string | null;
  test: { name: string; unit: string | null; reference_range: string | null } | null;
};

// ---------------------------------------------------------------------------
// Enter results
// ---------------------------------------------------------------------------
export function EnterResultsDialog({ order, onClose }: { order: LabOrderSummary | null; onClose: () => void }) {
  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && onClose()}>
      {order && (
        <DialogContent size="xl" title={`Results: ${order.test?.name ?? 'Lab test'}`} description={`${order.patientName} · ordered ${fmtDateTime(order.ordered_at)}`}>
          <EnterResultsForm key={order.id} order={order} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

type FormRow = ResultRow & { key: number };
let rowSeq = 0;
const withKey = (r: ResultRow): FormRow => ({ ...r, key: ++rowSeq });

function EnterResultsForm({ order, onDone }: { order: LabOrderSummary; onDone: () => void }) {
  const { orgId } = useOrg();
  const [rows, setRows] = useState<FormRow[]>(() => templateFor(order.test).map(withKey));

  const update = (i: number, patch: Partial<ResultRow>) =>
    setRows((rs) =>
      rs.map((r, j) => {
        if (j !== i) return r;
        const next = { ...r, ...patch };
        // Suggest the abnormal flag when the value or range changes; the user can still override it.
        if ('value' in patch || 'reference_range' in patch) {
          const flag = outOfRange(next.value, next.reference_range);
          if (flag !== null) next.is_abnormal = flag;
        }
        return next;
      }),
    );

  const filled = rows.filter((r) => r.parameter.trim() && r.value.trim());
  const abnormal = filled.filter((r) => r.is_abnormal).length;

  const save = useAction(
    async () => {
      if (!filled.length) throw new Error('Enter at least one value');
      const sb = getSupabase();
      if (!order.collected_at) {
        unwrap(await sb.from('lab_orders').update({ collected_at: new Date().toISOString() }).eq('id', order.id).select('id').single());
      }
      unwrap(
        await sb
          .from('lab_results')
          .insert(
            filled.map((r) => ({
              order_id: order.id,
              organization_id: orgId!,
              patient_id: order.patient_id,
              parameter: r.parameter.trim(),
              value: r.value.trim(),
              unit: r.unit.trim() || null,
              reference_range: r.reference_range.trim() || null,
              is_abnormal: r.is_abnormal,
            })),
          )
          .select('id'),
      );
    },
    { success: 'Results saved and order completed', invalidate: [['labs'], ['dashboard'], ['patients']], onSuccess: onDone },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      {order.clinical_notes && (
        <p className="mb-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
          <span className="font-medium">Clinical notes: </span>
          {order.clinical_notes}
        </p>
      )}

      <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.1fr)_auto_auto] gap-2 px-1 pb-1.5 text-xs font-medium text-muted-foreground md:grid">
        <span>Parameter</span>
        <span>Value</span>
        <span>Unit</span>
        <span>Reference range</span>
        <span className="w-16 text-center">Abnormal</span>
        <span className="w-8" />
      </div>
      <ul className="grid gap-3 md:gap-2">
        {rows.map((r, i) => (
          <li
            key={r.key}
            className={cn(
              'grid grid-cols-2 gap-2 rounded-lg border border-border p-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.1fr)_auto_auto] md:items-center md:border-0 md:p-0',
              r.is_abnormal && 'border-danger/30',
            )}
          >
            <Input aria-label="Parameter" placeholder="Parameter" value={r.parameter} onChange={(e) => update(i, { parameter: e.target.value })} className="col-span-2 md:col-span-1" />
            <Input
              aria-label={`${r.parameter || 'Parameter'} value`}
              placeholder="Value"
              value={r.value}
              onChange={(e) => update(i, { value: e.target.value })}
              autoFocus={i === 0}
              className={cn('tabular', r.is_abnormal && 'border-danger text-danger')}
            />
            <Input aria-label="Unit" placeholder="Unit" value={r.unit} onChange={(e) => update(i, { unit: e.target.value })} />
            <Input aria-label="Reference range" placeholder="e.g. 3.5 - 5.1" value={r.reference_range} onChange={(e) => update(i, { reference_range: e.target.value })} className="col-span-2 md:col-span-1" />
            <label className="flex w-16 cursor-pointer items-center justify-center gap-1.5 text-xs md:justify-center">
              <input type="checkbox" checked={r.is_abnormal} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, is_abnormal: e.target.checked } : x)))} className="size-4 accent-[var(--danger)]" />
              <span className="md:sr-only">Abnormal</span>
            </label>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
              disabled={rows.length === 1}
              aria-label={`Remove ${r.parameter || 'row'}`}
              className="justify-self-end"
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setRows((rs) => [...rs, withKey({ parameter: '', value: '', unit: '', reference_range: '', is_abnormal: false })])}>
        <Plus /> Add parameter
      </Button>

      <DialogFooter>
        <p className="mr-auto self-center text-xs text-muted-foreground">
          {filled.length} of {rows.length} filled
          {abnormal > 0 && <span className="font-medium text-danger"> · {abnormal} abnormal</span>}
        </p>
        <Button type="button" variant="outline" onClick={onDone} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!filled.length}>
          Save results
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// View results
// ---------------------------------------------------------------------------
export function ViewResultsDialog({ order, onClose }: { order: LabOrderSummary | null; onClose: () => void }) {
  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && onClose()}>
      {order && (
        <DialogContent size="lg" title={order.test?.name ?? 'Lab results'} description={order.patientName}>
          <ResultsTable order={order} />
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}

function ResultsTable({ order }: { order: LabOrderSummary }) {
  const { orgId } = useOrg();
  const results = useQuery({
    queryKey: ['labs', 'results', order.id],
    enabled: !!orgId,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('lab_results')
          .select('id, parameter, value, unit, reference_range, is_abnormal, recorded_at, recorder:profiles!lab_results_recorded_by_fkey(full_name)')
          .eq('organization_id', orgId!)
          .eq('order_id', order.id)
          .order('recorded_at')
          .order('parameter'),
      ),
  });
  const abnormal = results.data?.filter((r) => r.is_abnormal).length ?? 0;
  const recorder = results.data?.[0]?.recorder?.full_name;

  return (
    <div className="grid gap-4">
      <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 text-xs sm:grid-cols-4">
        <Meta label="Priority" value={<StatusBadge status={order.priority} />} />
        <Meta label="Ordered" value={fmtDateTime(order.ordered_at)} />
        <Meta label="Collected" value={fmtDateTime(order.collected_at)} />
        <Meta label="Reported" value={fmtDateTime(order.completed_at)} />
      </dl>
      {order.clinical_notes && (
        <p className="text-sm">
          <span className="font-medium">Clinical notes: </span>
          <span className="text-muted-foreground">{order.clinical_notes}</span>
        </p>
      )}
      {results.error ? (
        <ErrorState error={results.error} />
      ) : results.isLoading ? (
        <div className="grid gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      ) : !results.data?.length ? (
        <EmptyState icon={AlertTriangle} title="No values recorded" description="This order was completed without result values." />
      ) : (
        <>
          {abnormal > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
              <AlertTriangle className="size-4" /> {abnormal} value{abnormal === 1 ? '' : 's'} outside the reference range
            </div>
          )}
          <div className="rounded-lg border border-border">
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Parameter</TH>
                  <TH className="text-right">Value</TH>
                  <TH>Unit</TH>
                  <TH>Reference</TH>
                  <TH className="w-20" />
                </TR>
              </THead>
              <TBody>
                {results.data.map((r) => (
                  <TR key={r.id} className={cn(r.is_abnormal && 'bg-danger-soft/50 hover:bg-danger-soft/70')}>
                    <TD className="font-medium">{r.parameter}</TD>
                    <TD className={cn('text-right font-semibold tabular', r.is_abnormal && 'text-danger')}>{r.value}</TD>
                    <TD className="text-muted-foreground">{r.unit ?? ''}</TD>
                    <TD className="text-muted-foreground">{r.reference_range ?? '—'}</TD>
                    <TD className="text-right">{r.is_abnormal && <Badge tone="danger">Abnormal</Badge>}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          {recorder && <p className="text-xs text-muted-foreground">Reported by {recorder}</p>}
        </>
      )}
    </div>
  );
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate font-medium">{value}</dd>
    </div>
  );
}
