'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useSettings, unwrap } from '@/lib/queries';
import { Constants } from '@/lib/supabase/database.types';
import type { Enum, Row } from '@/lib/types';
import { titleCase } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { Switch } from '@/components/ui/misc';

type WardType = Enum<'ward_type'>;
export const WARD_TYPES = Constants.intellicare.Enums.ward_type;
const CRITICAL_CARE: WardType[] = ['icu', 'cardiac'];
const INVALIDATE = [['wards'], ['beds'], ['dashboard']];

export type WardSummary = Pick<Row<'wards'>, 'id' | 'name' | 'ward_type' | 'floor' | 'price_per_day'> & { beds: { label: string }[] };

function useCurrency() {
  // unwrap() infers `null` for single-row queries, so restate the row type here.
  return (useSettings().data as Row<'organization_settings'> | null | undefined)?.currency ?? 'INR';
}

export function AddWardDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add ward" description="Create a ward and its beds in one step. Critical-care wards mark their beds as ICU.">
        <AddWardForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AddWardForm({ onDone }: { onDone: () => void }) {
  const { orgId } = useOrg();
  const currency = useCurrency();
  const [name, setName] = useState('');
  const [type, setType] = useState<WardType>('general');
  const [floor, setFloor] = useState('');
  const [price, setPrice] = useState('1500');
  const [count, setCount] = useState('10');
  const [prefix, setPrefix] = useState('');

  const n = Math.max(0, Math.min(200, Math.floor(Number(count) || 0)));
  const labelPrefix = prefix.trim() || defaultPrefix(name);
  const preview = n ? [bedLabel(labelPrefix, 1, n), n > 1 ? bedLabel(labelPrefix, n, n) : null].filter(Boolean).join(' … ') : 'No beds';

  const create = useAction(
    async () => {
      const supabase = getSupabase();
      const ward = unwrap(
        await supabase
          .from('wards')
          .insert({ organization_id: orgId!, name: name.trim(), ward_type: type, floor: floor.trim() || null, price_per_day: Number(price) || 0 })
          .select('id')
          .single(),
      ) as { id: string } | null;
      if (!ward) throw new Error('Ward could not be created');
      if (n > 0) {
        const isIcu = CRITICAL_CARE.includes(type);
        unwrap(
          await supabase.from('beds').insert(
            Array.from({ length: n }, (_, i) => ({ organization_id: orgId!, ward_id: ward.id, label: bedLabel(labelPrefix, i + 1, n), is_icu: isIcu })),
          ),
        );
      }
    },
    { success: `${name.trim() || 'Ward'} added with ${n} bed${n === 1 ? '' : 's'}`, invalidate: INVALIDATE, onSuccess: onDone },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate(undefined);
      }}
      className="grid gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Ward name" htmlFor="ward-name">
          <Input id="ward-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ward 3B" autoFocus />
        </Field>
        <Field label="Type" htmlFor="ward-type">
          <Select id="ward-type" value={type} onChange={(e) => setType(e.target.value as WardType)}>
            {WARD_TYPES.map((t) => (
              <option key={t} value={t}>
                {wardTypeLabel(t)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Floor" htmlFor="ward-floor">
          <Input id="ward-floor" value={floor} onChange={(e) => setFloor(e.target.value)} placeholder="e.g. 3" />
        </Field>
        <Field label={`Price per day (${currency})`} htmlFor="ward-price">
          <Input id="ward-price" type="number" required min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field label="Number of beds" htmlFor="ward-beds">
          <Input id="ward-beds" type="number" min={0} max={200} value={count} onChange={(e) => setCount(e.target.value)} />
        </Field>
        <Field label="Bed label prefix" htmlFor="ward-prefix" hint={`Beds will be labelled ${preview}`}>
          <Input id="ward-prefix" maxLength={12} value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder={defaultPrefix(name) || 'e.g. 3B-'} />
        </Field>
      </div>
      <DialogFooter className="mt-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={create.isPending}>
          <Plus /> Add ward
        </Button>
      </DialogFooter>
    </form>
  );
}

export function EditWardDialog({ ward, onClose }: { ward: WardSummary | null; onClose: () => void }) {
  return (
    <Dialog open={!!ward} onOpenChange={(o) => !o && onClose()}>
      {ward && (
        <DialogContent title={`Edit ${ward.name}`} description="The daily rate applies to draft invoices generated from now on." size="sm">
          <EditWardForm ward={ward} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function EditWardForm({ ward, onDone }: { ward: WardSummary; onDone: () => void }) {
  const currency = useCurrency();
  const [name, setName] = useState(ward.name);
  const [floor, setFloor] = useState(ward.floor ?? '');
  const [price, setPrice] = useState(String(ward.price_per_day));

  const save = useAction(
    async () =>
      unwrap(
        await getSupabase()
          .from('wards')
          .update({ name: name.trim(), floor: floor.trim() || null, price_per_day: Number(price) || 0 })
          .eq('id', ward.id),
      ),
    { success: 'Ward updated', invalidate: INVALIDATE, onSuccess: onDone },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
      className="grid gap-4"
    >
      <Field label="Ward name" htmlFor="edit-ward-name">
        <Input id="edit-ward-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Floor" htmlFor="edit-ward-floor">
        <Input id="edit-ward-floor" value={floor} onChange={(e) => setFloor(e.target.value)} />
      </Field>
      <Field label={`Price per day (${currency})`} htmlFor="edit-ward-price">
        <Input id="edit-ward-price" type="number" required min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
      </Field>
      <DialogFooter className="mt-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          Save changes
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AddBedDialog({ ward, onClose }: { ward: WardSummary | null; onClose: () => void }) {
  return (
    <Dialog open={!!ward} onOpenChange={(o) => !o && onClose()}>
      {ward && (
        <DialogContent title={`Add bed to ${ward.name}`} size="sm">
          <AddBedForm ward={ward} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function AddBedForm({ ward, onDone }: { ward: WardSummary; onDone: () => void }) {
  const { orgId } = useOrg();
  const [label, setLabel] = useState(() => suggestNextLabel(ward));
  const [icu, setIcu] = useState(CRITICAL_CARE.includes(ward.ward_type));

  const add = useAction(
    async () => unwrap(await getSupabase().from('beds').insert({ organization_id: orgId!, ward_id: ward.id, label: label.trim(), is_icu: icu })),
    { success: `Bed ${label.trim()} added`, invalidate: INVALIDATE, onSuccess: onDone },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate(undefined);
      }}
      className="grid gap-4"
    >
      <Field label="Bed label" htmlFor="bed-label" hint="Must be unique within the ward.">
        <Input id="bed-label" required maxLength={20} value={label} onChange={(e) => setLabel(e.target.value)} autoFocus />
      </Field>
      <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 text-sm">
        <span>
          <span className="font-medium">Critical-care bed</span>
          <span className="block text-xs text-muted-foreground">Counts towards ICU capacity on the dashboard.</span>
        </span>
        <Switch checked={icu} onCheckedChange={setIcu} aria-label="Critical-care bed" />
      </label>
      <DialogFooter className="mt-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={add.isPending}>
          <Plus /> Add bed
        </Button>
      </DialogFooter>
    </form>
  );
}

export function wardTypeLabel(t: WardType) {
  return t === 'icu' ? 'ICU' : titleCase(t);
}

function defaultPrefix(name: string) {
  const compact = name.trim().replace(/^ward\s+/i, '').replace(/\s+/g, '').slice(0, 6).toUpperCase();
  return compact ? `${compact}-` : '';
}

function bedLabel(prefix: string, i: number, total: number) {
  return `${prefix}${String(i).padStart(String(total).length < 2 ? 2 : String(total).length, '0')}`;
}

/** Continue the ward's numbering: "3B-07" → "3B-08"; falls back to "<n+1>". */
function suggestNextLabel(ward: WardSummary) {
  const last = [...ward.beds].map((b) => b.label).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
  const m = last?.match(/^(.*?)(\d+)$/);
  if (!m) return String(ward.beds.length + 1);
  return `${m[1]}${String(Number(m[2]) + 1).padStart(m[2].length, '0')}`;
}
