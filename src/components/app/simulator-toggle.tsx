'use client';

import { useEffect, useState } from 'react';
import { Radio } from 'lucide-react';
import { toast } from 'sonner';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { Tooltip } from '@/components/ui/misc';
import { cn } from '@/lib/utils';

const KEY = 'intellicare.simulator';
const INTERVAL_MS = 15_000;

/** Streams synthetic bedside-monitor readings for every active admission (demo / training mode). */
export function SimulatorToggle() {
  const { orgId, can } = useOrg();
  const [on, setOn] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the per-tab choice
    setOn(window.sessionStorage.getItem(KEY) === '1');
  }, []);

  useEffect(() => {
    if (!on || !orgId) return;
    let cancelled = false;
    const tick = async () => {
      const { error } = await getSupabase().rpc('simulate_vitals_tick', { p_org: orgId });
      if (error && !cancelled) {
        toast.error(`Simulator stopped: ${error.message}`);
        setOn(false);
        window.sessionStorage.removeItem(KEY);
      }
    };
    tick();
    const id = setInterval(tick, INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [on, orgId]);

  if (!can.clinical) return null;

  return (
    <Tooltip content={on ? 'Streaming simulated monitor data every 15 s' : 'Stream simulated bedside-monitor data (demo mode)'} side="bottom">
      <button
        onClick={() => {
          const next = !on;
          setOn(next);
          if (next) window.sessionStorage.setItem(KEY, '1');
          else window.sessionStorage.removeItem(KEY);
        }}
        className={cn(
          'hidden h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition sm:inline-flex',
          on ? 'border-success/40 bg-success-soft text-success' : 'border-border text-muted-foreground hover:bg-accent',
        )}
      >
        <span className="relative flex size-2">
          {on && <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-75" />}
          <span className={cn('relative inline-flex size-2 rounded-full', on ? 'bg-success' : 'bg-muted-foreground/50')} />
        </span>
        <Radio className="size-3.5" />
        {on ? 'Live feed on' : 'Live feed'}
      </button>
    </Tooltip>
  );
}
