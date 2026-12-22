'use client';

import { useQuery } from '@tanstack/react-query';
import { addDays } from 'date-fns';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap } from '@/lib/queries';

const APPOINTMENT_SELECT =
  'id, scheduled_at, duration_minutes, status, reason, location, patient_id, doctor_id, patient:patients(id, full_name, mrn, date_of_birth, gender), doctor:profiles!appointments_doctor_id_fkey(id, full_name)';

/** Local-midnight bounds for a yyyy-MM-dd day. */
export function dayBounds(day: string) {
  const start = new Date(`${day}T00:00:00`);
  return { start, end: addDays(start, 1) };
}

async function fetchDay(orgId: string, day: string) {
  const { start, end } = dayBounds(day);
  return unwrap(
    await getSupabase()
      .from('appointments')
      .select(APPOINTMENT_SELECT)
      .eq('organization_id', orgId)
      .gte('scheduled_at', start.toISOString())
      .lt('scheduled_at', end.toISOString())
      .order('scheduled_at'),
  );
}
export type Appointment = Awaited<ReturnType<typeof fetchDay>>[number];

export function useDayAppointments(day: string) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['appointments', orgId, day],
    enabled: !!orgId && /^\d{4}-\d{2}-\d{2}$/.test(day),
    refetchInterval: 60_000,
    queryFn: () => fetchDay(orgId!, day),
  });
}
