'use client';

import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';

export type DoseTarget = {
  prescriptionId: string;
  patientId: string;
  patientName: string;
  medication: string;
  dose: string;
  route: string;
  frequency: string;
  allergies: string | null;
};

const OUTCOMES = [
  { value: 'given', label: 'Given', tone: 'border-success/40 bg-success-soft text-success' },
  { value: 'held', label: 'Held', tone: 'border-warning/40 bg-warning-soft text-warning' },
  { value: 'refused', label: 'Refused', tone: 'border-danger/40 bg-danger-soft text-danger' },
  { value: 'missed', label: 'Missed', tone: 'border-danger/40 bg-danger-soft text-danger' },
] as const;
type Outcome = (typeof OUTCOMES)[number]['value'];

export function RecordDoseDialog({ target, onClose }: { target: DoseTarget | null; onClose: () => void }) {
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      {target && (
        <DialogContent title={`Record ${target.medication}`} description={`${target.patientName} · ${target.dose} ${target.route} · ${target.frequency}`}>
          <RecordDoseForm key={target.prescriptionId} target={target} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function RecordDoseForm({ target, onDone }: { target: DoseTarget; onDone: () => void }) {
  const { orgId } = useOrg();
  const [status, setStatus] = useState<Outcome>('given');
  const [dose, setDose] = useState(target.dose);
  const [notes, setNotes] = useState('');
  const needsReason = status !== 'given';

  const record = useAction(
    async () => {
      unwrap(
        await getSupabase()
          .from('medication_administrations')
          .insert({
            prescription_id: target.prescriptionId,
            organization_id: orgId!,
            patient_id: target.patientId,
            status,
            dose_given: dose.trim(),
            notes: notes.trim() || null,
          })
          .select('id')
          .single(),
      );
    },
    {
      success: status === 'given' ? `${target.medication} recorded as given` : `Dose recorded as ${status}`,
      invalidate: [['mar'], ['patients']],
      onSuccess: onDone,
    },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        record.mutate(undefined);
      }}
      className="grid gap-4"
    >
      {target.allergies && (
        <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            Documented allergy: <strong>{target.allergies}</strong>. Check the medication before giving.
          </span>
        </div>
      )}

      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Outcome</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {OUTCOMES.map((o) => (
            <label
              key={o.value}
              className={cn(
                'flex cursor-pointer items-center justify-center rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40',
                status === o.value && o.tone,
              )}
            >
              <input type="radio" name="status" value={o.value} checked={status === o.value} onChange={() => setStatus(o.value)} className="sr-only" />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>

      <Field label="Dose given" htmlFor="dose-given" hint={status === 'given' ? `Prescribed: ${target.dose}` : 'The dose that was due'}>
        <Input id="dose-given" value={dose} onChange={(e) => setDose(e.target.value)} required maxLength={60} />
      </Field>

      <Field label={needsReason ? 'Reason' : 'Notes'} htmlFor="dose-notes" hint={needsReason ? 'Required when a dose is not given' : 'Optional, e.g. site or patient response'}>
        <Textarea
          id="dose-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          required={needsReason}
          maxLength={500}
          placeholder={needsReason ? 'e.g. Nil by mouth for theatre, BP 88/50' : ''}
        />
      </Field>

      <DialogFooter className="mt-2">
        <Button type="button" variant="outline" onClick={onDone} disabled={record.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={record.isPending}>
          Save record
        </Button>
      </DialogFooter>
    </form>
  );
}
