'use client';

import { useRouter } from 'next/navigation';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import type { Patient } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

function clean(v: FormDataEntryValue | null) {
  const s = String(v ?? '').trim();
  return s.length ? s : null;
}

/** Register a new patient, or edit an existing one when `patient` is given. */
export function PatientFormDialog({
  open,
  onOpenChange,
  patient,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient?: Patient;
}) {
  const { orgId } = useOrg();
  const router = useRouter();

  const save = useAction(
    async (form: FormData) => {
      const values = {
        full_name: String(form.get('full_name')).trim(),
        date_of_birth: String(form.get('date_of_birth')),
        gender: String(form.get('gender')) as Patient['gender'],
        blood_group: clean(form.get('blood_group')),
        phone: clean(form.get('phone')),
        email: clean(form.get('email'))?.toLowerCase() ?? null,
        emergency_contact: clean(form.get('emergency_contact')),
        address: clean(form.get('address')),
        allergies: clean(form.get('allergies')),
        chronic_conditions: clean(form.get('chronic_conditions')),
      };
      const supabase = getSupabase();
      if (patient) {
        return unwrap(await supabase.from('patients').update(values).eq('id', patient.id).select('id').single());
      }
      return unwrap(await supabase.from('patients').insert({ ...values, organization_id: orgId! }).select('id').single());
    },
    {
      success: patient ? 'Patient updated' : 'Patient registered',
      invalidate: [['patients'], ['patient'], ['dashboard']],
      onSuccess: (row) => {
        onOpenChange(false);
        if (!patient) router.push(`/app/patients/${row.id}`);
      },
    },
  );

  const today = new Date().toISOString().slice(0, 10);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        title={patient ? 'Edit patient details' : 'Register patient'}
        description={patient ? `MRN ${patient.mrn}` : 'A medical record number is assigned automatically.'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(new FormData(e.currentTarget));
          }}
          className="grid gap-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="full_name" className="sm:col-span-2">
              <Input id="full_name" name="full_name" required maxLength={150} defaultValue={patient?.full_name} autoFocus />
            </Field>
            <Field label="Date of birth" htmlFor="date_of_birth">
              <Input id="date_of_birth" name="date_of_birth" type="date" required max={today} defaultValue={patient?.date_of_birth} />
            </Field>
            <Field label="Sex" htmlFor="gender">
              <Select id="gender" name="gender" required defaultValue={patient?.gender ?? ''}>
                <option value="" disabled>Select…</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="Blood group" htmlFor="blood_group">
              <Select id="blood_group" name="blood_group" defaultValue={patient?.blood_group ?? ''}>
                <option value="">Unknown</option>
                {BLOOD.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </Select>
            </Field>
            <Field label="Phone" htmlFor="phone">
              <Input id="phone" name="phone" type="tel" defaultValue={patient?.phone ?? ''} />
            </Field>
            <Field label="Email" htmlFor="email" hint="Used to invite the patient to the portal.">
              <Input id="email" name="email" type="email" defaultValue={patient?.email ?? ''} />
            </Field>
            <Field label="Emergency contact" htmlFor="emergency_contact">
              <Input id="emergency_contact" name="emergency_contact" defaultValue={patient?.emergency_contact ?? ''} placeholder="Name and phone" />
            </Field>
            <Field label="Address" htmlFor="address" className="sm:col-span-2">
              <Input id="address" name="address" defaultValue={patient?.address ?? ''} />
            </Field>
            <Field label="Allergies" htmlFor="allergies">
              <Textarea id="allergies" name="allergies" rows={2} defaultValue={patient?.allergies ?? ''} placeholder="e.g. Penicillin (rash)" />
            </Field>
            <Field label="Chronic conditions" htmlFor="chronic_conditions">
              <Textarea id="chronic_conditions" name="chronic_conditions" rows={2} defaultValue={patient?.chronic_conditions ?? ''} />
            </Field>
          </div>
          <DialogFooter className="mt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {patient ? 'Save changes' : 'Register patient'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
