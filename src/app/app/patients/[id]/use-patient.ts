'use client';

import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { ADMISSION_SELECT, unwrap } from '@/lib/queries';

export function usePatient(id: string) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['patient', id, 'record'],
    enabled: !!orgId && !!id,
    queryFn: async () => {
      const supabase = getSupabase();
      const [patient, admissions] = await Promise.all([
        supabase.from('patients').select('*').eq('id', id).eq('organization_id', orgId!).maybeSingle(),
        supabase.from('admissions').select(ADMISSION_SELECT).eq('patient_id', id).order('admitted_at', { ascending: false }),
      ]);
      const p = unwrap(patient);
      const stays = unwrap(admissions) ?? [];
      return { patient: p, stays, active: stays.find((s) => s.status === 'active') ?? null };
    },
  });
}

export type PatientRecord = NonNullable<ReturnType<typeof usePatient>['data']>;
export type Stay = PatientRecord['stays'][number];

export function useLatestVitals(admissionId?: string | null) {
  return useQuery({
    queryKey: ['patient', 'vitals', admissionId, 'latest'],
    enabled: !!admissionId,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('vitals')
          .select('*')
          .eq('admission_id', admissionId!)
          .order('recorded_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ),
  });
}
