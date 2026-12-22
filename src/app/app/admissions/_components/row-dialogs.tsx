'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRightLeft, LogOut } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useAvailableBeds, unwrap } from '@/lib/queries';
import type { Enum } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/input';
import { ADMISSION_INVALIDATE, groupBedsByWard, type CensusAdmission } from './data';

export function TransferDialog({ admission, onClose }: { admission: CensusAdmission | null; onClose: () => void }) {
  return (
    <Dialog open={!!admission} onOpenChange={(o) => !o && onClose()}>
      {admission && (
        <DialogContent
          title={`Transfer ${admission.patient?.full_name ?? 'patient'}`}
          description={admission.bed ? `Currently in ${admission.ward?.name ?? 'ward'} · ${admission.bed.label}. The old bed is flagged for cleaning.` : 'Assign this patient to a bed.'}
          size="sm"
        >
          <TransferForm admission={admission} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function TransferForm({ admission, onDone }: { admission: CensusAdmission; onDone: () => void }) {
  const beds = useAvailableBeds();
  const groups = useMemo(() => groupBedsByWard(beds.data), [beds.data]);
  const [bedId, setBedId] = useState('');
  const transfer = useAction(async () => unwrap(await getSupabase().rpc('transfer_patient', { p_admission: admission.id, p_bed: bedId })), {
    success: 'Patient transferred',
    invalidate: ADMISSION_INVALIDATE,
    onSuccess: onDone,
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (bedId) transfer.mutate(undefined);
      }}
    >
      <Field label="New bed" htmlFor="transfer-bed" hint={beds.data && !beds.data.length ? 'No beds are available right now.' : undefined}>
        <Select id="transfer-bed" required value={bedId} onChange={(e) => setBedId(e.target.value)} disabled={beds.isLoading}>
          <option value="" disabled>
            {beds.isLoading ? 'Loading beds…' : 'Select an available bed'}
          </option>
          {groups.map((g) => (
            <optgroup key={g.ward} label={g.ward}>
              {g.beds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                  {b.is_icu ? ' · ICU' : ''}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!bedId} loading={transfer.isPending}>
          <ArrowRightLeft /> Transfer
        </Button>
      </DialogFooter>
    </form>
  );
}

type DischargeStatus = Exclude<Enum<'admission_status'>, 'active'>;
const OUTCOMES: { value: DischargeStatus; label: string }[] = [
  { value: 'discharged', label: 'Discharged home' },
  { value: 'transferred', label: 'Transferred to another facility' },
  { value: 'deceased', label: 'Deceased' },
];

export function DischargeDialog({ admission, onClose }: { admission: CensusAdmission | null; onClose: () => void }) {
  return (
    <Dialog open={!!admission} onOpenChange={(o) => !o && onClose()}>
      {admission && (
        <DialogContent
          title={`Discharge ${admission.patient?.full_name ?? 'patient'}`}
          description="Open alerts are resolved, active prescriptions are completed, the bed is sent for cleaning and a draft invoice is generated."
        >
          <DischargeForm admission={admission} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function DischargeForm({ admission, onDone }: { admission: CensusAdmission; onDone: () => void }) {
  const { can } = useOrg();
  const router = useRouter();
  const [summary, setSummary] = useState('');
  const [status, setStatus] = useState<DischargeStatus>('discharged');

  const discharge = useAction(
    async () =>
      unwrap(await getSupabase().rpc('discharge_patient', { p_admission: admission.id, p_summary: summary.trim() || undefined, p_status: status })),
    {
      invalidate: [...ADMISSION_INVALIDATE, ['alerts'], ['billing'], ['invoices']],
      onSuccess: (invoiceId) => {
        const label = OUTCOMES.find((o) => o.value === status)?.label ?? 'Discharged';
        if (invoiceId && can.viewBilling) {
          toast.success(`${admission.patient?.full_name ?? 'Patient'}: ${label.toLowerCase()}`, {
            description: 'A draft invoice is ready for review.',
            action: { label: 'View invoice', onClick: () => router.push(`/app/billing/${invoiceId}`) },
          });
        } else {
          toast.success(`${admission.patient?.full_name ?? 'Patient'}: ${label.toLowerCase()}`);
        }
        onDone();
      },
    },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        discharge.mutate(undefined);
      }}
      className="grid gap-4"
    >
      <Field label="Outcome" htmlFor="discharge-status">
        <Select id="discharge-status" value={status} onChange={(e) => setStatus(e.target.value as DischargeStatus)}>
          {OUTCOMES.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Discharge summary" htmlFor="discharge-summary" hint="Course in hospital, condition at discharge, follow-up plan.">
        <Textarea
          id="discharge-summary"
          required
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          className="min-h-32"
          placeholder="e.g. Treated with IV antibiotics for 5 days, afebrile for 48 h, tolerating oral diet. Review in OPD in 1 week."
        />
      </Field>
      <DialogFooter className="mt-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant={status === 'deceased' ? 'danger' : 'default'} loading={discharge.isPending}>
          <LogOut /> Confirm discharge
        </Button>
      </DialogFooter>
    </form>
  );
}
