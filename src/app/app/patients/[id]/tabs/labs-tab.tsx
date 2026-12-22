'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FlaskConical, Plus } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useLabCatalog, unwrap } from '@/lib/queries';
import { cn, fmtDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/clinical-badges';
import type { PatientRecord } from '../use-patient';

export function LabsTab({ record }: { record: PatientRecord }) {
  const { can } = useOrg();
  const pid = record.patient!.id;
  const [ordering, setOrdering] = useState(false);

  const orders = useQuery({
    queryKey: ['patient', pid, 'labs'],
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('lab_orders')
          .select('*, test:lab_tests(name, category), results:lab_results(id, parameter, value, unit, reference_range, is_abnormal)')
          .eq('patient_id', pid)
          .order('ordered_at', { ascending: false }),
      ),
  });

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Laboratory</CardTitle>
          <CardDescription>Orders and results for this patient. Results are entered by the lab from the Labs page.</CardDescription>
        </div>
        {can.orderLabs && (
          <Button size="sm" onClick={() => setOrdering(true)}>
            <Plus /> Order test
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {orders.isLoading ? (
          <Skeleton className="h-32" />
        ) : !orders.data?.length ? (
          <EmptyState icon={FlaskConical} title="No lab orders yet" />
        ) : (
          <ul className="grid gap-3">
            {orders.data.map((o) => {
              const abnormal = o.results.some((r) => r.is_abnormal);
              return (
                <li key={o.id} className={cn('rounded-lg border p-4', abnormal ? 'border-danger/30' : 'border-border')}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">{o.test?.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {o.test?.category} · ordered {fmtDateTime(o.ordered_at)}
                        {o.completed_at ? ` · resulted ${fmtDateTime(o.completed_at)}` : ''}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {o.priority !== 'routine' && <StatusBadge status={o.priority} />}
                      <StatusBadge status={o.status} />
                    </div>
                  </div>
                  {o.results.length > 0 && (
                    <div className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
                      {o.results.map((r) => (
                        <div key={r.id} className="flex items-baseline justify-between gap-2 border-b border-dashed border-border pb-1">
                          <span className="text-muted-foreground">{r.parameter}</span>
                          <span className={cn('font-medium tabular', r.is_abnormal && 'text-danger')}>
                            {r.value} {r.unit}
                            {r.reference_range && <span className="ml-1 text-[11px] font-normal text-muted-foreground">({r.reference_range})</span>}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {o.clinical_notes && <p className="mt-2 text-xs text-muted-foreground">Notes: {o.clinical_notes}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
      {can.orderLabs && <OrderLabDialog open={ordering} onOpenChange={setOrdering} record={record} />}
    </Card>
  );
}

function OrderLabDialog({ open, onOpenChange, record }: { open: boolean; onOpenChange: (o: boolean) => void; record: PatientRecord }) {
  const catalog = useLabCatalog();
  const patient = record.patient!;
  const save = useAction(
    async (form: FormData) =>
      unwrap(
        await getSupabase()
          .from('lab_orders')
          .insert({
            organization_id: patient.organization_id,
            patient_id: patient.id,
            admission_id: record.active?.id ?? null,
            test_id: String(form.get('test')),
            priority: String(form.get('priority')),
            clinical_notes: String(form.get('notes') ?? '').trim() || null,
          })
          .select('id')
          .single(),
      ),
    { success: 'Lab test ordered', invalidate: [['patient', patient.id], ['labs'], ['dashboard']], onSuccess: () => onOpenChange(false) },
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Order lab test" description={`For ${patient.full_name}`}>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(new FormData(e.currentTarget));
          }}
        >
          <Field label="Test" htmlFor="test">
            <Select id="test" name="test" required defaultValue="">
              <option value="" disabled>Select a test…</option>
              {(catalog.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>{t.name} · {t.category}</option>
              ))}
            </Select>
          </Field>
          <Field label="Priority" htmlFor="priority">
            <Select id="priority" name="priority" defaultValue="routine">
              <option value="routine">Routine</option>
              <option value="urgent">Urgent</option>
              <option value="stat">STAT</option>
            </Select>
          </Field>
          <Field label="Clinical notes" htmlFor="notes">
            <Textarea id="notes" name="notes" rows={2} placeholder="Indication, relevant history" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>Place order</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
