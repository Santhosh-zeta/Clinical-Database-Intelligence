'use client';

import { useDeferredValue, useId, useState } from 'react';
import { Search, X } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { usePatientSearch } from '@/lib/queries';
import { age, titleCase } from '@/lib/utils';
import { Input, Label } from '@/components/ui/input';
import { Avatar, Skeleton } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';

export type PickedPatient = {
  id: string;
  full_name: string;
  mrn: string;
  date_of_birth: string;
  gender: string;
};

/** Searchable patient selector used by the order / request / booking dialogs. */
export function PatientPicker({
  value,
  onChange,
  label = 'Patient',
  autoFocus,
}: {
  value: PickedPatient | null;
  onChange: (patient: PickedPatient | null) => void;
  label?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [term, setTerm] = useState('');
  const deferred = useDeferredValue(term);
  const results = usePatientSearch(deferred);

  if (value) {
    return (
      <div className="grid gap-1.5">
        <Label>{label}</Label>
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2">
          <Avatar name={value.full_name} className="size-7" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{value.full_name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {value.mrn} · {age(value.date_of_birth)} y · {titleCase(value.gender)}
            </p>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" onClick={() => onChange(null)} aria-label="Change patient">
            <X />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Search by name or MRN"
          className="pl-9"
          autoFocus={autoFocus}
          autoComplete="off"
        />
      </div>
      <div className="max-h-52 overflow-y-auto rounded-lg border border-border scrollbar-thin" role="listbox" aria-label="Matching patients">
        {results.isLoading ? (
          <div className="grid gap-1 p-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : !results.data?.length ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">No patients match “{term.trim()}”.</p>
        ) : (
          <ul className="divide-y divide-border">
            {results.data.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => onChange(p)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                >
                  <Avatar name={p.full_name} className="size-7" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.mrn} · {age(p.date_of_birth)} y · {titleCase(p.gender)}
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** The id of the patient's current inpatient stay, if any (so orders link to the admission). */
export async function activeAdmissionId(orgId: string, patientId: string): Promise<string | null> {
  const { data, error } = await getSupabase()
    .from('admissions')
    .select('id')
    .eq('organization_id', orgId)
    .eq('patient_id', patientId)
    .eq('status', 'active')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.id ?? null;
}
