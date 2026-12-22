'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, Plus, Trash2 } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { fmtDateTime, titleCase } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState } from '@/components/app/empty-state';
import type { PatientRecord } from '../use-patient';

const SEV_TONE = { mild: 'neutral', moderate: 'warning', severe: 'danger', critical: 'danger' } as const;

export function DiagnosesTab({ record }: { record: PatientRecord }) {
  const { can } = useOrg();
  const patient = record.patient!;
  const [adding, setAdding] = useState(false);

  const dx = useQuery({
    queryKey: ['patient', patient.id, 'diagnoses'],
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('diagnoses')
          .select('*, doctor:profiles(full_name)')
          .eq('patient_id', patient.id)
          .order('created_at', { ascending: false }),
      ),
  });

  const remove = useAction(async (id: string) => unwrap(await getSupabase().from('diagnoses').delete().eq('id', id).select('id')), {
    success: 'Diagnosis removed',
    invalidate: [['patient', patient.id]],
  });

  const save = useAction(
    async (form: FormData) =>
      unwrap(
        await getSupabase()
          .from('diagnoses')
          .insert({
            organization_id: patient.organization_id,
            patient_id: patient.id,
            admission_id: record.active?.id ?? null,
            description: String(form.get('description')).trim(),
            icd10_code: String(form.get('icd10') ?? '').trim().toUpperCase() || null,
            severity: String(form.get('severity')),
            kind: String(form.get('kind')),
          })
          .select('id')
          .single(),
      ),
    { success: 'Diagnosis recorded', invalidate: [['patient', patient.id]], onSuccess: () => setAdding(false) },
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Diagnoses</CardTitle>
        {can.diagnose && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus /> Add diagnosis
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {dx.isLoading ? (
          <Skeleton className="h-24" />
        ) : !dx.data?.length ? (
          <EmptyState icon={FileText} title="No diagnoses recorded" />
        ) : (
          <ul className="divide-y divide-border">
            {dx.data.map((d) => (
              <li key={d.id} className="flex items-start justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">
                    {d.description}
                    {d.icd10_code && <span className="ml-2 font-mono text-xs text-muted-foreground">{d.icd10_code}</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {d.doctor?.full_name ?? 'Unknown'} · {fmtDateTime(d.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge>{titleCase(d.kind)}</Badge>
                  <Badge tone={SEV_TONE[d.severity as keyof typeof SEV_TONE] ?? 'neutral'}>{titleCase(d.severity)}</Badge>
                  {can.diagnose && (
                    <Button variant="ghost" size="icon-sm" aria-label="Remove diagnosis" onClick={() => remove.mutate(d.id)}>
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent title="Add diagnosis">
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(new FormData(e.currentTarget));
            }}
          >
            <Field label="Diagnosis" htmlFor="description" className="sm:col-span-2">
              <Input id="description" name="description" required placeholder="e.g. Community-acquired pneumonia" />
            </Field>
            <Field label="ICD-10 code" htmlFor="icd10" hint="Optional">
              <Input id="icd10" name="icd10" placeholder="J18.9" />
            </Field>
            <Field label="Type" htmlFor="kind">
              <Select id="kind" name="kind" defaultValue="primary">
                <option value="primary">Primary</option>
                <option value="secondary">Secondary</option>
                <option value="differential">Differential</option>
              </Select>
            </Field>
            <Field label="Severity" htmlFor="severity">
              <Select id="severity" name="severity" defaultValue="moderate">
                <option value="mild">Mild</option>
                <option value="moderate">Moderate</option>
                <option value="severe">Severe</option>
                <option value="critical">Critical</option>
              </Select>
            </Field>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
              <Button type="submit" loading={save.isPending}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
