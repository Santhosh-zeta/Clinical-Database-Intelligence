'use client';

import { useMemo, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useLabCatalog, unwrap } from '@/lib/queries';
import type { Row } from '@/lib/types';
import { fmtMoney } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/input';
import { useCurrency } from './_components/use-currency';
import { activeAdmissionId, PatientPicker, type PickedPatient } from './_components/patient-picker';

const PRIORITIES = [
  { value: 'routine', label: 'Routine' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'stat', label: 'STAT (immediate)' },
] as const;

export function NewLabOrderDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New lab order" description="The order goes straight to the lab queue. It links to the patient's current stay if they are admitted.">
        {open && <NewLabOrderForm onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function NewLabOrderForm({ onDone }: { onDone: () => void }) {
  const { orgId } = useOrg();
  const catalog = useLabCatalog();
  const currency = useCurrency();
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [testId, setTestId] = useState('');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]['value']>('routine');
  const [notes, setNotes] = useState('');

  const byCategory = useMemo(() => {
    const map = new Map<string, Row<'lab_tests'>[]>();
    for (const t of catalog.data ?? []) {
      const key = t.category ?? 'Other';
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [catalog.data]);
  const test = catalog.data?.find((t) => t.id === testId);

  const order = useAction(
    async () => {
      if (!patient || !orgId) throw new Error('Choose a patient');
      const admission_id = await activeAdmissionId(orgId, patient.id);
      unwrap(
        await getSupabase()
          .from('lab_orders')
          .insert({ organization_id: orgId, patient_id: patient.id, admission_id, test_id: testId, priority, clinical_notes: notes.trim() || null })
          .select('id')
          .single(),
      );
    },
    { success: 'Lab order placed', invalidate: [['labs'], ['dashboard'], ['patients']], onSuccess: onDone },
  );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        order.mutate(undefined);
      }}
    >
      <PatientPicker value={patient} onChange={setPatient} autoFocus />

      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <Field label="Test" htmlFor="lab-test" hint={test ? `${test.reference_range ?? 'No reference range'} · about ${test.turnaround_hours} h · ${fmtMoney(test.price, currency)}` : undefined}>
          <Select id="lab-test" value={testId} onChange={(e) => setTestId(e.target.value)} required disabled={catalog.isLoading}>
            <option value="" disabled>
              {catalog.isLoading ? 'Loading tests…' : 'Choose a test'}
            </option>
            {byCategory.map(([category, tests]) => (
              <optgroup key={category} label={category}>
                {tests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="lab-priority">
          <Select id="lab-priority" value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className="sm:w-44">
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Clinical notes" htmlFor="lab-notes" hint="Optional. What the lab should know, e.g. on anticoagulants, query sepsis.">
        <Textarea id="lab-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
      </Field>

      <DialogFooter className="mt-2">
        <Button type="button" variant="outline" onClick={onDone} disabled={order.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={order.isPending} disabled={!patient || !testId}>
          Place order
        </Button>
      </DialogFooter>
    </form>
  );
}
