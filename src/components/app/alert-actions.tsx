'use client';

import { useState } from 'react';
import { Check, CheckCheck } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/input';
import type { Alert } from '@/lib/types';

export function AlertActions({ alert, compact }: { alert: Pick<Alert, 'id' | 'status'>; compact?: boolean }) {
  const { can } = useOrg();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const invalidate = [['alerts'], ['dashboard'], ['patient']];

  const ack = useAction(async () => unwrap(await getSupabase().rpc('acknowledge_alert', { p_alert: alert.id })), {
    success: 'Alert acknowledged',
    invalidate,
  });
  const resolve = useAction(async () => unwrap(await getSupabase().rpc('resolve_alert', { p_alert: alert.id, p_note: note || undefined })), {
    success: 'Alert resolved',
    invalidate,
    onSuccess: () => {
      setOpen(false);
      setNote('');
    },
  });

  if (!can.clinical || alert.status === 'resolved') return null;
  const size = compact ? 'sm' : 'md';

  return (
    <div className="flex items-center gap-1.5">
      {alert.status !== 'acknowledged' && (
        <Button size={size} variant="outline" loading={ack.isPending} onClick={() => ack.mutate(undefined)}>
          <Check /> Acknowledge
        </Button>
      )}
      <Button size={size} variant={alert.status === 'acknowledged' ? 'outline' : 'ghost'} onClick={() => setOpen(true)}>
        <CheckCheck /> Resolve
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Resolve alert" description="Record what was done so the next clinician has context." size="sm">
          <Field label="Resolution note" htmlFor="note">
            <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Reviewed at bedside, fluids started, repeat obs in 30 min" />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={resolve.isPending} onClick={() => resolve.mutate(undefined)}>Resolve</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
