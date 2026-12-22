'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { ADMISSION_SELECT, unwrap, type useActiveAdmissions } from '@/lib/queries';

export type CensusAdmission = NonNullable<ReturnType<typeof useActiveAdmissions>['data']>[number];

/** Admissions closed (discharged, transferred out or deceased) in the last 30 days. */
export function useRecentDischarges(enabled: boolean) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['admissions', 'discharged', orgId],
    enabled: !!orgId && enabled,
    queryFn: async () => {
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      return unwrap(
        await getSupabase()
          .from('admissions')
          .select(ADMISSION_SELECT)
          .eq('organization_id', orgId!)
          .neq('status', 'active')
          .gte('discharged_at', since)
          .order('discharged_at', { ascending: false })
          .limit(500),
      );
    },
  });
}

/** Debounce a fast-changing value (search boxes) so we don't query on every keystroke. */
export function useDebounced<T>(value: T, delayMs = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

export const ADMISSION_INVALIDATE = [['admissions'], ['beds'], ['wards'], ['dashboard'], ['patients'], ['patient']];

type BedOption = { id: string; label: string; is_icu: boolean; ward: { id: string; name: string; ward_type: string } | null };

/** Group available beds by ward name for <optgroup> rendering. */
export function groupBedsByWard(beds: BedOption[] | undefined) {
  const groups = new Map<string, BedOption[]>();
  for (const b of beds ?? []) {
    const key = b.ward?.name ?? 'Unassigned';
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ward, items]) => ({ ward, beds: items.sort((x, y) => x.label.localeCompare(y.label, undefined, { numeric: true })) }));
}
