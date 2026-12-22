'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Search, UserPlus } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useAction, useActiveAdmissions, useAvailableBeds, usePatientSearch, useStaff, unwrap } from '@/lib/queries';
import { age, titleCase } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Avatar, Skeleton } from '@/components/ui/misc';
import { Badge } from '@/components/ui/badge';
import { ADMISSION_INVALIDATE, groupBedsByWard, useDebounced } from './data';

type PatientOption = NonNullable<ReturnType<typeof usePatientSearch>['data']>[number];

export function AdmitDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Admit patient" description="Assign a bed and attending clinician. Monitoring starts with the first set of observations." size="lg">
        <AdmitForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AdmitForm({ onDone }: { onDone: () => void }) {
  const [term, setTerm] = useState('');
  const [chosen, setChosen] = useState<PatientOption | null>(null);
  const [bedId, setBedId] = useState('');
  const [attendingId, setAttendingId] = useState('');
  const [reason, setReason] = useState('');
  const [diagnosis, setDiagnosis] = useState('');

  const search = usePatientSearch(useDebounced(term));
  const active = useActiveAdmissions();
  const beds = useAvailableBeds();
  const staff = useStaff(['doctor', 'admin']);

  const admittedIds = useMemo(() => new Set((active.data ?? []).map((a) => a.patient_id)), [active.data]);
  const bedGroups = useMemo(() => groupBedsByWard(beds.data), [beds.data]);

  const admit = useAction(
    async () =>
      unwrap(
        await getSupabase().rpc('admit_patient', {
          p_patient: chosen!.id,
          p_bed: (bedId || null) as string,
          p_attending: attendingId || undefined,
          p_reason: reason.trim() || undefined,
          p_diagnosis: diagnosis.trim() || undefined,
        }),
      ),
    { success: 'Patient admitted', invalidate: ADMISSION_INVALIDATE, onSuccess: onDone },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (chosen) admit.mutate(undefined);
      }}
      className="grid gap-5"
    >
      <Field label="Patient">
        {chosen ? (
          <div className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary-soft/40 px-3 py-2.5">
            <Avatar name={chosen.full_name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{chosen.full_name}</p>
              <p className="text-xs text-muted-foreground">
                {chosen.mrn} · {age(chosen.date_of_birth)} y · {titleCase(chosen.gender)}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setChosen(null)}
            >
              Change
            </Button>
          </div>
        ) : (
          <div className="rounded-lg border border-border">
            <div className="relative border-b border-border p-2">
              <Search className="pointer-events-none absolute left-4.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                aria-label="Search patients"
                placeholder="Search by name or MRN"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="border-0 pl-8 shadow-none focus-visible:ring-0"
              />
            </div>
            <ul className="max-h-56 overflow-y-auto p-1 scrollbar-thin" aria-label="Matching patients">
              {search.isLoading ? (
                Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="m-1 h-11" />)
              ) : !search.data?.length ? (
                <li className="px-3 py-6 text-center text-sm text-muted-foreground">No patients match “{term}”.</li>
              ) : (
                search.data.map((p) => {
                  const inpatient = admittedIds.has(p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={inpatient}
                        onClick={() => setChosen(p)}
                        className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
                      >
                        <Avatar name={p.full_name} className="size-7 text-[10px]" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{p.full_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {p.mrn} · {age(p.date_of_birth)} y · {titleCase(p.gender)}
                          </p>
                        </div>
                        {inpatient && <Badge tone="info">Already admitted</Badge>}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
            <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground">
              <span>Can&apos;t find them?</span>
              <Link href="/app/patients?new=1" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                <UserPlus className="size-3.5" /> Register new patient
              </Link>
            </div>
          </div>
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bed" htmlFor="admit-bed" hint={beds.data && !beds.data.length ? 'No beds are free right now — admit without a bed and assign one later.' : 'Optional — can be assigned later.'}>
          <Select id="admit-bed" value={bedId} onChange={(e) => setBedId(e.target.value)} disabled={beds.isLoading}>
            <option value="">No bed yet</option>
            {bedGroups.map((g) => (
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
        <Field label="Attending clinician" htmlFor="admit-attending" hint="Defaults to you.">
          <Select id="admit-attending" value={attendingId} onChange={(e) => setAttendingId(e.target.value)} disabled={staff.isLoading}>
            <option value="">Me</option>
            {staff.data?.map((m) => (
              <option key={m.id} value={m.user_id}>
                {m.profile?.full_name ?? m.profile?.email ?? 'Unnamed'}
                {m.title ? ` — ${m.title}` : ''}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Reason for admission" htmlFor="admit-reason">
        <Input id="admit-reason" required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Shortness of breath, 3 days" />
      </Field>
      <Field label="Working diagnosis" htmlFor="admit-dx">
        <Textarea id="admit-dx" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="e.g. Community-acquired pneumonia, rule out PE" className="min-h-16" />
      </Field>

      <DialogFooter className="mt-1">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!chosen} loading={admit.isPending}>
          <Check /> Admit patient
        </Button>
      </DialogFooter>
    </form>
  );
}
