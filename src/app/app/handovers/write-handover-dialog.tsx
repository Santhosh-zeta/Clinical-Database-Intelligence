'use client';

import { useMemo, useState } from 'react';
import { BedDouble } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useActiveAdmissions, useWards, unwrap } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { EwsScore } from '@/components/app/clinical-badges';
import { SHIFT_META, type Shift } from './shifts';

function currentShift(): Shift {
  const h = new Date().getHours();
  return h >= 7 && h < 14 ? 'morning' : h >= 14 && h < 21 ? 'evening' : 'night';
}

export function WriteHandoverDialog({ open, onOpenChange, defaultWardId }: { open: boolean; onOpenChange: (open: boolean) => void; defaultWardId: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" title="Write handover" description="Summarise the ward, then add a line for each patient the next shift should know about. Blank updates are left out.">
        {open && <HandoverForm defaultWardId={defaultWardId} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function HandoverForm({ defaultWardId, onDone }: { defaultWardId: string; onDone: () => void }) {
  const { orgId } = useOrg();
  const wards = useWards();
  const admissions = useActiveAdmissions();
  const [wardId, setWardId] = useState(defaultWardId);
  const [shift, setShift] = useState<Shift>(currentShift);
  const [summary, setSummary] = useState('');
  const [updates, setUpdates] = useState<Record<string, string>>({});

  const patients = useMemo(
    () => (admissions.data ?? []).filter((a) => a.ward_id === wardId).sort((a, b) => (a.bed?.label ?? '').localeCompare(b.bed?.label ?? '', undefined, { numeric: true })),
    [admissions.data, wardId],
  );
  const filled = patients.filter((a) => updates[a.id]?.trim()).length;

  const save = useAction(
    async () => {
      const patient_updates = patients
        .filter((a) => updates[a.id]?.trim())
        .map((a) => ({ patient: a.patient?.full_name ?? 'Patient', update: updates[a.id].trim() }));
      unwrap(
        await getSupabase()
          .from('handovers')
          .insert({ organization_id: orgId!, ward_id: wardId, shift, summary: summary.trim(), patient_updates })
          .select('id')
          .single(),
      );
    },
    { success: 'Handover saved', invalidate: [['handovers']], onSuccess: onDone },
  );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Ward" htmlFor="handover-ward">
          <Select id="handover-ward" value={wardId} onChange={(e) => setWardId(e.target.value)} required disabled={wards.isLoading}>
            <option value="" disabled>
              {wards.isLoading ? 'Loading wards…' : 'Choose a ward'}
            </option>
            {wards.data?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </Field>
        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Shift</legend>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(SHIFT_META) as Shift[]).map((s) => {
              const meta = SHIFT_META[s];
              return (
                <label
                  key={s}
                  className={cn(
                    'flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border text-sm font-medium transition hover:bg-muted/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40',
                    shift === s && 'border-primary/40 bg-primary-soft text-primary',
                  )}
                >
                  <input type="radio" name="shift" value={s} checked={shift === s} onChange={() => setShift(s)} className="sr-only" />
                  <meta.icon className="size-4" /> {meta.label}
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      <Field label="Ward summary" htmlFor="handover-summary" hint="Staffing, bed state, pending admissions or discharges, anything ward-wide.">
        <Textarea id="handover-summary" value={summary} onChange={(e) => setSummary(e.target.value)} required maxLength={4000} className="min-h-24" />
      </Field>

      <div className="grid gap-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">Patient updates</p>
          {wardId && patients.length > 0 && (
            <span className="text-xs text-muted-foreground">
              {filled} of {patients.length} written
            </span>
          )}
        </div>
        {!wardId ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Choose a ward to list its inpatients.</p>
        ) : admissions.isLoading ? (
          <div className="grid gap-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : patients.length === 0 ? (
          <p className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            <BedDouble className="size-4" /> No inpatients on this ward right now.
          </p>
        ) : (
          <ul className="grid max-h-[42vh] gap-2 overflow-y-auto pr-1 scrollbar-thin">
            {patients.map((a) => (
              <li key={a.id} className="grid gap-2 rounded-lg border border-border p-2 sm:grid-cols-[minmax(0,220px)_1fr] sm:items-center">
                <div className="flex min-w-0 items-center gap-2">
                  <EwsScore score={a.latest_ews_score} category={a.latest_ews_category} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{a.patient?.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {a.bed ? `Bed ${a.bed.label}` : 'No bed'} · {a.diagnosis ?? a.reason ?? 'No diagnosis'}
                    </p>
                  </div>
                </div>
                <Input
                  aria-label={`Update for ${a.patient?.full_name ?? 'patient'}`}
                  value={updates[a.id] ?? ''}
                  onChange={(e) => setUpdates((u) => ({ ...u, [a.id]: e.target.value }))}
                  placeholder="Leave blank if nothing to hand over"
                  maxLength={600}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      <DialogFooter className="mt-2">
        <Button type="button" variant="outline" onClick={onDone} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!wardId || !summary.trim()}>
          Save handover
        </Button>
      </DialogFooter>
    </form>
  );
}
