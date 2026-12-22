'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarRange, Pill, UserRound } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { unwrap } from '@/lib/queries';
import type { Patient } from '@/lib/types';
import { cn, fmtDate } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { StatusBadge } from '@/components/app/clinical-badges';
import { CareTeamNote, PatientGate } from '../_components/patient';

const ROUTE_LABEL: Record<string, string> = {
  oral: 'By mouth',
  IV: 'Into a vein (IV)',
  IM: 'Injection into a muscle',
  SC: 'Injection under the skin',
  topical: 'Applied to the skin',
  inhaled: 'Inhaled',
  sublingual: 'Under the tongue',
  PR: 'Rectal',
};

export function PortalMedications() {
  return <PatientGate>{(patient) => <Medications patient={patient} />}</PatientGate>;
}

function useMedications(patientId: string) {
  return useQuery({
    queryKey: ['portal', 'medications', patientId],
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('prescriptions')
          .select(
            'id, dose, frequency, route, start_date, end_date, status, notes, medication:medications(name, generic_name, form, category), prescriber:profiles!prescriptions_prescribed_by_fkey(full_name)',
          )
          .eq('patient_id', patientId)
          .order('start_date', { ascending: false }),
      ),
  });
}

type Prescription = NonNullable<ReturnType<typeof useMedications>['data']>[number];

function Medications({ patient }: { patient: Patient }) {
  const { data, isLoading, error } = useMedications(patient.id);
  const current = data?.filter((p) => p.status === 'active' || p.status === 'on_hold') ?? [];
  const past = data?.filter((p) => p.status === 'completed' || p.status === 'cancelled') ?? [];

  return (
    <div className="animate-fade-in">
      <PageHeader title="Your medications" description="Medicines prescribed for you, how to take them and who prescribed them." />
      <CareTeamNote className="mb-6">
        Never stop, start or change a medicine without speaking to your doctor or pharmacist first, even if you feel better.
      </CareTeamNote>
      {error && <ErrorState error={error} className="mb-6" />}

      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      ) : !data?.length ? (
        <EmptyState icon={Pill} title="No medications on your record" description="Prescriptions from your care team will be listed here." />
      ) : (
        <div className="grid gap-8">
          <section>
            <h2 className="mb-3 text-sm font-semibold">Current ({current.length})</h2>
            {current.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {current.map((p) => (
                  <MedicationCard key={p.id} p={p} />
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">You have no current prescriptions.</p>
            )}
          </section>
          {past.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold">Past ({past.length})</h2>
              <div className="grid gap-3 md:grid-cols-2">
                {past.map((p) => (
                  <MedicationCard key={p.id} p={p} muted />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function MedicationCard({ p, muted }: { p: Prescription; muted?: boolean }) {
  return (
    <Card className={cn('p-4', muted && 'bg-muted/30')}>
      <div className="flex items-start gap-3">
        <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', muted ? 'bg-muted text-muted-foreground' : 'bg-primary-soft text-primary')}>
          <Pill className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{p.medication?.name ?? 'Medication'}</p>
              {p.medication?.generic_name && p.medication.generic_name !== p.medication.name && (
                <p className="truncate text-xs text-muted-foreground">{p.medication.generic_name}</p>
              )}
            </div>
            <StatusBadge status={p.status} />
          </div>
          <p className="mt-3 text-sm">
            <span className="font-medium">{p.dose}</span> · {p.frequency} · {ROUTE_LABEL[p.route] ?? p.route}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <CalendarRange className="size-3.5" /> {fmtDate(p.start_date)}
              {p.end_date ? ` – ${fmtDate(p.end_date)}` : ' onwards'}
            </span>
            {p.prescriber?.full_name && (
              <span className="flex items-center gap-1">
                <UserRound className="size-3.5" /> {p.prescriber.full_name}
              </span>
            )}
          </div>
          {p.notes && <p className="mt-2 rounded-md bg-muted px-2.5 py-1.5 text-xs">{p.notes}</p>}
        </div>
      </div>
    </Card>
  );
}
