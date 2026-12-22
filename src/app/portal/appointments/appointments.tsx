'use client';

import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { CalendarDays, Clock, MapPin, UserRound } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { unwrap } from '@/lib/queries';
import type { Patient } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { StatusBadge } from '@/components/app/clinical-badges';
import { PatientGate } from '../_components/patient';

export function PortalAppointments() {
  return <PatientGate>{(patient) => <Appointments patient={patient} />}</PatientGate>;
}

function useAppointments(patientId: string) {
  return useQuery({
    queryKey: ['portal', 'appointments', patientId],
    queryFn: async () => {
      const rows = unwrap(
        await getSupabase()
          .from('appointments')
          .select('id, scheduled_at, duration_minutes, status, reason, location, doctor:profiles!appointments_doctor_id_fkey(full_name)')
          .eq('patient_id', patientId)
          .order('scheduled_at'),
      );
      const now = Date.now();
      const isUpcoming = (a: (typeof rows)[number]) =>
        (a.status === 'scheduled' || a.status === 'checked_in') && new Date(a.scheduled_at).getTime() + a.duration_minutes * 60_000 >= now;
      return { upcoming: rows.filter(isUpcoming), past: rows.filter((a) => !isUpcoming(a)).reverse() };
    },
  });
}

type Appointment = NonNullable<ReturnType<typeof useAppointments>['data']>['upcoming'][number];

function Appointments({ patient }: { patient: Patient }) {
  const { data, isLoading, error } = useAppointments(patient.id);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Your appointments" description="Upcoming visits and your appointment history. To book, change or cancel, please contact the front desk." />
      {error && <ErrorState error={error} className="mb-6" />}

      {isLoading ? (
        <div className="grid gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : !data || (data.upcoming.length === 0 && data.past.length === 0) ? (
        <EmptyState icon={CalendarDays} title="No appointments yet" description="When your care team books a visit for you, it will show up here." />
      ) : (
        <div className="grid gap-8">
          <section>
            <h2 className="mb-3 text-sm font-semibold">Upcoming ({data.upcoming.length})</h2>
            {data.upcoming.length ? (
              <div className="grid gap-3">
                {data.upcoming.map((a) => (
                  <AppointmentCard key={a.id} a={a} />
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Nothing booked right now.</p>
            )}
          </section>
          {data.past.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold">Past ({data.past.length})</h2>
              <div className="grid gap-3">
                {data.past.map((a) => (
                  <AppointmentCard key={a.id} a={a} past />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function AppointmentCard({ a, past }: { a: Appointment; past?: boolean }) {
  const at = new Date(a.scheduled_at);
  return (
    <Card className={cn('flex gap-4 p-4', past && 'bg-muted/30')}>
      <div
        className={cn(
          'flex w-16 shrink-0 flex-col items-center justify-center rounded-lg py-2',
          past ? 'bg-muted text-muted-foreground' : 'bg-primary-soft text-primary',
        )}
      >
        <span className="text-[11px] font-medium uppercase">{format(at, 'MMM')}</span>
        <span className="text-2xl font-semibold leading-tight tabular">{format(at, 'd')}</span>
        <span className="text-[11px]">{format(at, 'yyyy')}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="font-medium">{format(at, 'EEEE, HH:mm')}</p>
          <StatusBadge status={a.status} />
        </div>
        {a.reason && <p className="mt-0.5 text-sm">{a.reason}</p>}
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="size-3.5" /> {a.duration_minutes} min
          </span>
          {a.doctor?.full_name && (
            <span className="flex items-center gap-1">
              <UserRound className="size-3.5" /> {a.doctor.full_name}
            </span>
          )}
          {a.location && (
            <span className="flex items-center gap-1">
              <MapPin className="size-3.5" /> {a.location}
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}
