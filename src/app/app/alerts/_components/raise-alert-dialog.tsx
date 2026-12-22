'use client';

import { useState } from 'react';
import { BellPlus } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useActiveAdmissions, useSettings, unwrap } from '@/lib/queries';
import type { AlertSeverity, Row } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';

const SEVERITIES: { value: AlertSeverity; label: string }[] = [
  { value: 'low', label: 'Low — for awareness' },
  { value: 'medium', label: 'Medium — review this shift' },
  { value: 'high', label: 'High — review within the response window' },
  { value: 'critical', label: 'Critical — immediate response' },
];

export function RaiseAlertDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Raise an alert" description="Flag a concern about an inpatient. The attending clinician and charge staff are notified straight away.">
        <RaiseAlertForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function RaiseAlertForm({ onDone }: { onDone: () => void }) {
  const { orgId } = useOrg();
  const admissions = useActiveAdmissions();
  const settings = useSettings();
  const [admissionId, setAdmissionId] = useState('');
  const [severity, setSeverity] = useState<AlertSeverity>('high');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const raise = useAction(
    async () => {
      const admission = admissions.data?.find((a) => a.id === admissionId);
      if (!admission || !orgId) throw new Error('Pick an inpatient first');
      // unwrap() infers `null` for single-row queries, so restate the row type here.
      const windowMin = (settings.data as Row<'organization_settings'> | null | undefined)?.response_window_minutes ?? 15;
      return unwrap(
        await getSupabase()
          .from('alerts')
          .insert({
            organization_id: orgId,
            admission_id: admission.id,
            patient_id: admission.patient_id,
            alert_type: 'MANUAL',
            severity,
            title: title.trim(),
            message: message.trim(),
            response_deadline: new Date(Date.now() + windowMin * 60_000).toISOString(),
          })
          .select('id')
          .single(),
      );
    },
    { success: 'Alert raised — care team notified', invalidate: [['alerts'], ['dashboard'], ['patient']], onSuccess: onDone },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        raise.mutate(undefined);
      }}
      className="grid gap-4"
    >
      <Field label="Patient" htmlFor="raise-admission" hint={admissions.data && !admissions.data.length ? 'There are no active admissions to raise an alert for.' : undefined}>
        <Select id="raise-admission" required value={admissionId} onChange={(e) => setAdmissionId(e.target.value)} disabled={admissions.isLoading}>
          <option value="" disabled>
            {admissions.isLoading ? 'Loading inpatients…' : 'Select an inpatient'}
          </option>
          {admissions.data?.map((a) => (
            <option key={a.id} value={a.id}>
              {a.patient?.full_name ?? 'Unknown'} — {a.ward?.name ?? 'No ward'}
              {a.bed ? ` · ${a.bed.label}` : ''}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Severity" htmlFor="raise-severity">
        <Select id="raise-severity" value={severity} onChange={(e) => setSeverity(e.target.value as AlertSeverity)}>
          {SEVERITIES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Title" htmlFor="raise-title">
        <Input id="raise-title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. New onset confusion" />
      </Field>
      <Field label="Details" htmlFor="raise-message">
        <Textarea
          id="raise-message"
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="What you observed and what you need from the team."
        />
      </Field>
      <DialogFooter className="mt-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant={severity === 'critical' ? 'danger' : 'default'} disabled={!admissionId} loading={raise.isPending}>
          <BellPlus /> Raise alert
        </Button>
      </DialogFooter>
    </form>
  );
}
