'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useOrg } from '@/lib/org-context';
import { useRealtime } from './use-realtime';

/**
 * Re-fetch the given queries when rows change in any of `tables` for the current organization.
 * Bursts (e.g. the simulator writing 20 readings at once) are coalesced into one refetch.
 */
export function useLiveRefresh(tables: string[], keys: QueryKey[], delayMs = 1500) {
  const { orgId } = useOrg();
  const qc = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keysRef = useRef(keys);
  useEffect(() => {
    keysRef.current = keys;
  });

  const schedule = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      keysRef.current.forEach((k) => qc.invalidateQueries({ queryKey: k }));
    }, delayMs);
  }, [qc, delayMs]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const filter = orgId ? `organization_id=eq.${orgId}` : null;
  // Hooks can't be called in a loop over a dynamic list, so support up to four tables.
  useRealtime(tables[0] ?? 'alerts', tables[0] ? filter : null, schedule);
  useRealtime(tables[1] ?? 'alerts', tables[1] ? filter : null, schedule);
  useRealtime(tables[2] ?? 'alerts', tables[2] ? filter : null, schedule);
  useRealtime(tables[3] ?? 'alerts', tables[3] ? filter : null, schedule);
}
