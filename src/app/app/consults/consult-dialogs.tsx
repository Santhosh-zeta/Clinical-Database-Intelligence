'use client';

import { useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/input';
import { activeAdmissionId, PatientPicker, type PickedPatient } from '../labs/_components/patient-picker';
import type { Consult } from './consults-board';

const SPECIALTIES = [
  'Cardiology',
  'Critical Care',
  'Dermatology',
  'Dietetics',
  'Endocrinology',
  'Gastroenterology',
  'General Surgery',
  'Haematology',
  'Infectious Diseases',
  'Nephrology',
  'Neurology',
  'Obstetrics & Gynaecology',
  'Oncology',
  'Orthopaedics',
  'Paediatrics',
  'Physiotherapy',
  'Psychiatry',
  'Pulmonology',
  'Urology',
];

const PRIORITIES = [
  { value: 'routine', label: 'Routine (within 24 h)' },
  { value: 'urgent', label: 'Urgent (within 4 h)' },
  { value: 'emergent', label: 'Emergent (immediately)' },
] as const;

export function RequestConsultDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Request a consult" description="The specialist team sees it on the board straight away. Admitted patients are linked to their current stay.">
        {open && <RequestForm onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function RequestForm({ onDone }: { onDone: () => void }) {
  const { orgId } = useOrg();
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [specialty, setSpecialty] = useState('');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]['value']>('routine');
  const [reason, setReason] = useState('');

  const request = useAction(
    async () => {
      if (!patient || !orgId) throw new Error('Choose a patient');
      const admission_id = await activeAdmissionId(orgId, patient.id);
      unwrap(
        await getSupabase()
          .from('consults')
          .insert({ organization_id: orgId, patient_id: patient.id, admission_id, specialty, priority, reason: reason.trim() })
          .select('id')
          .single(),
      );
    },
    { success: 'Consult requested', invalidate: [['consults'], ['dashboard'], ['patients']], onSuccess: onDone },
  );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        request.mutate(undefined);
      }}
    >
      <PatientPicker value={patient} onChange={setPatient} autoFocus />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Specialty" htmlFor="consult-specialty">
          <Select id="consult-specialty" value={specialty} onChange={(e) => setSpecialty(e.target.value)} required>
            <option value="" disabled>
              Choose a specialty
            </option>
            {SPECIALTIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="consult-priority">
          <Select id="consult-priority" value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Reason for consult" htmlFor="consult-reason" hint="The clinical question you want answered.">
        <Textarea
          id="consult-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          minLength={5}
          maxLength={2000}
          placeholder="e.g. Troponin rising with new lateral ST depression. Please advise on anticoagulation and cath lab timing."
        />
      </Field>
      <DialogFooter className="mt-2">
        <Button type="button" variant="outline" onClick={onDone} disabled={request.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={request.isPending} disabled={!patient || !specialty || !reason.trim()}>
          Send request
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CompleteConsultDialog({ consult, onClose }: { consult: Consult | null; onClose: () => void }) {
  return (
    <Dialog open={!!consult} onOpenChange={(o) => !o && onClose()}>
      {consult && (
        <DialogContent size="lg" title={`Complete ${consult.specialty} consult`} description={`${consult.patient?.full_name ?? 'Patient'} · ${consult.reason}`}>
          <CompleteForm key={consult.id} consult={consult} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function CompleteForm({ consult, onDone }: { consult: Consult; onDone: () => void }) {
  const { orgId, user } = useOrg();
  const [findings, setFindings] = useState(consult.findings ?? '');
  const [recommendations, setRecommendations] = useState(consult.recommendations ?? '');

  const complete = useAction(
    async () => {
      unwrap(
        await getSupabase()
          .from('consults')
          .update({
            status: 'completed',
            findings: findings.trim(),
            recommendations: recommendations.trim(),
            completed_at: new Date().toISOString(),
            assigned_to: consult.assigned_to ?? user.id,
          })
          .eq('id', consult.id)
          .eq('organization_id', orgId!)
          .select('id')
          .single(),
      );
    },
    { success: 'Consult completed', invalidate: [['consults'], ['dashboard'], ['patients']], onSuccess: onDone },
  );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        complete.mutate(undefined);
      }}
    >
      <Field label="Findings" htmlFor="consult-findings" hint="History, examination and results you reviewed.">
        <Textarea id="consult-findings" value={findings} onChange={(e) => setFindings(e.target.value)} required maxLength={4000} className="min-h-28" autoFocus />
      </Field>
      <Field label="Recommendations" htmlFor="consult-recs" hint="What the primary team should do next.">
        <Textarea id="consult-recs" value={recommendations} onChange={(e) => setRecommendations(e.target.value)} required maxLength={4000} className="min-h-28" />
      </Field>
      <DialogFooter className="mt-2">
        <Button type="button" variant="outline" onClick={onDone} disabled={complete.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={complete.isPending} disabled={!findings.trim() || !recommendations.trim()}>
          Complete consult
        </Button>
      </DialogFooter>
    </form>
  );
}
