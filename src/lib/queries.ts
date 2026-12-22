'use client';

import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import type { DashboardStats } from '@/lib/types';
import { errorMessage } from '@/lib/utils';

/** Throw PostgREST errors so react-query treats them as failures. */
type PgError = { message: string };
/** The `data` type of a successful PostgREST response (works for strict unions and loose shapes). */
type OkData<R> = R extends { error: null; data: infer D }
  ? D
  : R extends { error: infer E; data: infer D }
    ? null extends E
      ? D
      : never
    : never;

export function unwrap<R extends { data: unknown; error: PgError | null }>(res: R): OkData<R> {
  if (res.error) throw new Error(res.error.message);
  return res.data as OkData<R>;
}

/** Mutation with toast feedback + cache invalidation. */
export function useAction<TVars, TResult = unknown>(
  fn: (vars: TVars) => Promise<TResult>,
  opts: { success?: string | ((r: TResult) => string); invalidate?: QueryKey[]; onSuccess?: (r: TResult, v: TVars) => void } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result, vars) => {
      if (opts.success) toast.success(typeof opts.success === 'function' ? opts.success(result) : opts.success);
      await Promise.all((opts.invalidate ?? []).map((k) => qc.invalidateQueries({ queryKey: k })));
      opts.onSuccess?.(result, vars);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}

export const ADMISSION_SELECT =
  '*, patient:patients(id, full_name, mrn, date_of_birth, gender, allergies), ward:wards(id, name, ward_type), bed:beds(id, label, is_icu), attending:profiles!admissions_attending_id_fkey(id, full_name)';

export function useDashboardStats() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['dashboard', orgId],
    enabled: !!orgId,
    refetchInterval: 60_000,
    queryFn: async () => unwrap(await getSupabase().rpc('dashboard_stats', { p_org: orgId! })) as unknown as DashboardStats,
  });
}

export function useActiveAdmissions() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['admissions', 'active', orgId],
    enabled: !!orgId,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('admissions')
          .select(ADMISSION_SELECT)
          .eq('organization_id', orgId!)
          .eq('status', 'active')
          .order('latest_ews_score', { ascending: false, nullsFirst: false })
          .order('admitted_at', { ascending: false }),
      ),
  });
}

/** Active staff of the organization, optionally filtered by role. */
export function useStaff(roles?: string[]) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['staff', orgId, roles?.join(',')],
    enabled: !!orgId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      let q = getSupabase()
        .from('memberships')
        .select('id, role, title, user_id, profile:profiles(id, full_name, email, avatar_url)')
        .eq('organization_id', orgId!)
        .eq('is_active', true)
        .neq('role', 'patient');
      if (roles?.length) q = q.in('role', roles as never);
      const rows = unwrap(await q);
      return rows.sort((a, b) => (a.profile?.full_name ?? '').localeCompare(b.profile?.full_name ?? ''));
    },
  });
}

export function useWards() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['wards', orgId],
    enabled: !!orgId,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('wards')
          .select('*, beds(id, label, status, is_icu)')
          .eq('organization_id', orgId!)
          .order('name'),
      ).map((w) => ({ ...w, beds: [...(w.beds ?? [])].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })) })),
  });
}

export function useAvailableBeds() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['beds', 'available', orgId],
    enabled: !!orgId,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('beds')
          .select('id, label, is_icu, ward:wards(id, name, ward_type)')
          .eq('organization_id', orgId!)
          .eq('status', 'available')
          .order('label'),
      ),
  });
}

export function useSettings() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['settings', orgId],
    enabled: !!orgId,
    queryFn: async () => unwrap(await getSupabase().from('organization_settings').select('*').eq('organization_id', orgId!).single()),
  });
}

export function usePatientSearch(term: string) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['patients', 'search', orgId, term],
    enabled: !!orgId,
    queryFn: async () => {
      let q = getSupabase().from('patients').select('id, full_name, mrn, date_of_birth, gender').eq('organization_id', orgId!).order('full_name').limit(20);
      const t = term.trim().replace(/[%,()]/g, ' ');
      if (t) q = q.or(`full_name.ilike.%${t}%,mrn.ilike.%${t}%`);
      return unwrap(await q);
    },
  });
}

export function useMedicationCatalog() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['medications', orgId],
    enabled: !!orgId,
    staleTime: 10 * 60_000,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('medications')
          .select('*')
          .or(`organization_id.is.null,organization_id.eq.${orgId}`)
          .order('name'),
      ),
  });
}

export function useLabCatalog() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['lab-tests', orgId],
    enabled: !!orgId,
    staleTime: 10 * 60_000,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('lab_tests')
          .select('*')
          .or(`organization_id.is.null,organization_id.eq.${orgId}`)
          .order('name'),
      ),
  });
}
