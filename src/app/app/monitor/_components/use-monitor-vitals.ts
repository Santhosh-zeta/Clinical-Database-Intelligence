'use client';

import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap } from '@/lib/queries';

export const WINDOW_MS = 2 * 3600_000;

const VITALS_COLUMNS = 'admission_id, recorded_at, heart_rate, systolic_bp, diastolic_bp, spo2, temperature, respiratory_rate';

export type MonitorReading = {
  admission_id: string;
  recorded_at: string;
  heart_rate: number | null;
  systolic_bp: number | null;
  diastolic_bp: number | null;
  spo2: number | null;
  temperature: number | null;
  respiratory_rate: number | null;
};

export type MonitorSeries = { latest: MonitorReading | null; points: MonitorReading[] };

/**
 * Vitals for every active admission in one round trip: the last two hours (for sparklines)
 * plus, for patients without a reading in that window, their most recent set of observations.
 */
export function useMonitorVitals(admissions: { id: string; last_vitals_at: string | null }[] | undefined) {
  const { orgId } = useOrg();
  const ids = (admissions ?? []).map((a) => a.id).sort();
  return useQuery({
    queryKey: ['vitals', 'monitor', orgId, ids.join(',')],
    enabled: !!orgId && ids.length > 0,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const supabase = getSupabase();
      const since = new Date(Date.now() - WINDOW_MS).toISOString();
      const recent = unwrap(
        await supabase
          .from('vitals')
          .select(VITALS_COLUMNS)
          .eq('organization_id', orgId!)
          .in('admission_id', ids)
          .gte('recorded_at', since)
          .order('recorded_at', { ascending: false })
          .limit(1000),
      ) as MonitorReading[];

      const seen = new Set(recent.map((r) => r.admission_id));
      const stale = (admissions ?? []).filter((a) => !seen.has(a.id) && a.last_vitals_at);
      let older: MonitorReading[] = [];
      if (stale.length) {
        // last_vitals_at is stamped from the reading's recorded_at, so an exact match finds it.
        older = unwrap(
          await supabase
            .from('vitals')
            .select(VITALS_COLUMNS)
            .eq('organization_id', orgId!)
            .in('admission_id', stale.map((a) => a.id))
            .in('recorded_at', stale.map((a) => a.last_vitals_at!))
            .order('recorded_at', { ascending: false }),
        ) as MonitorReading[];
      }

      const byAdmission = new Map<string, MonitorSeries>();
      for (const r of recent) {
        const s = byAdmission.get(r.admission_id) ?? { latest: r, points: [] };
        s.points.push(r);
        byAdmission.set(r.admission_id, s);
      }
      for (const r of older) {
        if (!byAdmission.has(r.admission_id)) byAdmission.set(r.admission_id, { latest: r, points: [] });
      }
      for (const s of byAdmission.values()) s.points.reverse();
      return byAdmission;
    },
  });
}
