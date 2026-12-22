'use client';

import { useEffect, useRef } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { DB_SCHEMA } from '@/lib/env';

type Event = 'INSERT' | 'UPDATE' | 'DELETE' | '*';

/**
 * Subscribe to Postgres changes on a table (RLS still applies to what is delivered).
 * `filter` uses PostgREST syntax, e.g. `organization_id=eq.<uuid>`.
 */
export function useRealtime(
  table: string,
  filter: string | null,
  onChange: (payload: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }) => void,
  event: Event = '*',
) {
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  });

  useEffect(() => {
    if (!filter) return;
    const supabase = getSupabase();
    const channel = supabase
      .channel(`rt:${table}:${filter}:${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes' as never,
        { event, schema: DB_SCHEMA, table, filter },
        (payload: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }) => cb.current(payload),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [table, filter, event]);
}
