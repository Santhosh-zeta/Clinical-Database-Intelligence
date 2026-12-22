'use client';

import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap } from '@/lib/queries';
import type { AlertSeverity, AlertStatus, Enum } from '@/lib/types';
import type { Json } from '@/lib/supabase/database.types';

export const ALERT_SELECT =
  '*, patient:patients(id, full_name, mrn), admission:admissions(id, ward:wards(name), bed:beds(label)), acknowledger:profiles!alerts_acknowledged_by_fkey(full_name), resolver:profiles!alerts_resolved_by_fkey(full_name)';

export type StatusFilter = 'open' | 'acknowledged' | 'resolved' | 'all';
export type AlertFilters = { status: StatusFilter; severity: AlertSeverity | ''; type: Enum<'alert_type'> | '' };

const STATUS_SETS: Record<Exclude<StatusFilter, 'all'>, AlertStatus[]> = {
  open: ['active', 'escalated'],
  acknowledged: ['acknowledged'],
  resolved: ['resolved'],
};

export function useAlertList(filters: AlertFilters) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['alerts', 'centre', orgId, filters],
    enabled: !!orgId,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      let q = getSupabase().from('alerts').select(ALERT_SELECT).eq('organization_id', orgId!);
      if (filters.status !== 'all') q = q.in('status', STATUS_SETS[filters.status]);
      if (filters.severity) q = q.eq('severity', filters.severity);
      if (filters.type) q = q.eq('alert_type', filters.type);
      // Open work is triaged by severity (enum order: low < … < critical); history reads newest first.
      if (filters.status === 'open') q = q.order('severity', { ascending: false });
      return unwrap(await q.order('triggered_at', { ascending: false }).limit(200));
    },
  });
}

export type AlertRow = NonNullable<ReturnType<typeof useAlertList>['data']>[number];

/** The alert a notification deep-linked to, in case it is outside the current page of results. */
export function useFocusedAlert(id: string | null) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['alerts', 'focus', orgId, id],
    enabled: !!orgId && !!id,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('alerts').select(ALERT_SELECT).eq('organization_id', orgId!).eq('id', id!).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

export function useAcknowledgedCount() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ['alerts', 'count', 'acknowledged', orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { count, error } = await getSupabase()
        .from('alerts')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId!)
        .eq('status', 'acknowledged');
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
  });
}

// ---- metadata helpers (alerts.metadata is free-form JSON written by the vitals pipeline) ----

function asObject(v: Json | undefined): Record<string, Json | undefined> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
}

function asStrings(v: Json | undefined): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

export const NEWS2_PARTS: { key: string; label: string }[] = [
  { key: 'rr', label: 'Resp. rate' },
  { key: 'spo2', label: 'SpO₂' },
  { key: 'oxygen', label: 'Supplemental O₂' },
  { key: 'bp', label: 'Systolic BP' },
  { key: 'hr', label: 'Heart rate' },
  { key: 'consciousness', label: 'Consciousness' },
  { key: 'temp', label: 'Temperature' },
];

export function readMetadata(metadata: Json) {
  const m = asObject(metadata);
  const components = asObject(m?.components);
  return {
    components: components
      ? NEWS2_PARTS.map((p) => ({ ...p, score: typeof components[p.key] === 'number' ? (components[p.key] as number) : 0 }))
      : null,
    breaches: asStrings(m?.breaches),
    signals: asStrings(m?.signals),
  };
}
