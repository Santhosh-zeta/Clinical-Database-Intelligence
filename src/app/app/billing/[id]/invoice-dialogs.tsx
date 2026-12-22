'use client';

import { useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { fmtMoney } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';

export const ITEM_TYPES = ['room', 'medication', 'lab', 'consult', 'procedure', 'other'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
const ITEM_LABEL: Record<ItemType, string> = { room: 'Room & stay', medication: 'Medication', lab: 'Lab test', consult: 'Consultation', procedure: 'Procedure', other: 'Other' };
export const itemLabel = (t: string) => ITEM_LABEL[t as ItemType] ?? t;

export async function recalculate(invoiceId: string) {
  unwrap(await getSupabase().rpc('recalculate_invoice', { p_invoice: invoiceId }));
}

const invalidate = (id: string) => [['billing', 'invoice', id], ['billing', 'items', id], ['billing', 'invoices'], ['dashboard']];

export function AddItemDialog({ open, onOpenChange, invoiceId, currency }: { open: boolean; onOpenChange: (o: boolean) => void; invoiceId: string; currency: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add line item" description="Totals and tax are recalculated when you save.">
        {open && <AddItemForm invoiceId={invoiceId} currency={currency} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function AddItemForm({ invoiceId, currency, onDone }: { invoiceId: string; currency: string; onDone: () => void }) {
  const { orgId } = useOrg();
  const [type, setType] = useState<ItemType>('procedure');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [price, setPrice] = useState('');
  const qty = Number(quantity);
  const unit = Number(price);
  const valid = description.trim() && qty > 0 && price !== '' && unit >= 0;

  const add = useAction(
    async () => {
      unwrap(
        await getSupabase()
          .from('invoice_items')
          .insert({ invoice_id: invoiceId, organization_id: orgId!, item_type: type, description: description.trim(), quantity: qty, unit_price: unit })
          .select('id')
          .single(),
      );
      await recalculate(invoiceId);
    },
    { success: 'Line item added', invalidate: invalidate(invoiceId), onSuccess: onDone },
  );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate(undefined);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
        <Field label="Type" htmlFor="item-type">
          <Select id="item-type" value={type} onChange={(e) => setType(e.target.value as ItemType)}>
            {ITEM_TYPES.map((t) => (
              <option key={t} value={t}>
                {ITEM_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Description" htmlFor="item-desc">
          <Input id="item-desc" value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={200} placeholder="e.g. Central line insertion" autoFocus />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Quantity" htmlFor="item-qty">
          <Input id="item-qty" type="number" inputMode="decimal" min={0.01} step={0.01} value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
        </Field>
        <Field label={`Unit price (${currency})`} htmlFor="item-price">
          <Input id="item-price" type="number" inputMode="decimal" min={0} step={0.01} value={price} onChange={(e) => setPrice(e.target.value)} required />
        </Field>
      </div>
      <p className="text-right text-sm text-muted-foreground">
        Line total <span className="font-semibold text-foreground tabular">{fmtMoney(valid ? Math.round(qty * unit * 100) / 100 : 0, currency)}</span>
      </p>
      <DialogFooter className="mt-0">
        <Button type="button" variant="outline" onClick={onDone} disabled={add.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={add.isPending} disabled={!valid}>
          Add item
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DiscountDialog({
  open,
  onOpenChange,
  invoiceId,
  subtotal,
  discount,
  currency,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  invoiceId: string;
  subtotal: number;
  discount: number;
  currency: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" title="Set discount" description={`Subtotal ${fmtMoney(subtotal, currency)}. Tax is charged on the amount after discount.`}>
        {open && <DiscountForm invoiceId={invoiceId} subtotal={subtotal} initial={discount} currency={currency} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function DiscountForm({ invoiceId, subtotal, initial, currency, onDone }: { invoiceId: string; subtotal: number; initial: number; currency: string; onDone: () => void }) {
  const { orgId } = useOrg();
  const [amount, setAmount] = useState(initial ? String(initial) : '');
  const value = amount === '' ? 0 : Number(amount);
  const valid = Number.isFinite(value) && value >= 0 && value <= subtotal;

  const save = useAction(
    async () => {
      unwrap(await getSupabase().from('invoices').update({ discount: value }).eq('id', invoiceId).eq('organization_id', orgId!).select('id').single());
      await recalculate(invoiceId);
    },
    { success: value ? 'Discount applied' : 'Discount removed', invalidate: invalidate(invoiceId), onSuccess: onDone },
  );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <Field label={`Discount amount (${currency})`} htmlFor="discount" error={!valid ? `Must be between 0 and ${fmtMoney(subtotal, currency)}` : undefined}>
        <Input id="discount" type="number" inputMode="decimal" min={0} max={subtotal} step={0.01} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus aria-invalid={!valid} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {[0, 5, 10, 15, 25].map((pct) => (
          <Button key={pct} type="button" size="sm" variant="outline" onClick={() => setAmount(pct ? String(Math.round(subtotal * pct) / 100) : '')}>
            {pct ? `${pct}%` : 'None'}
          </Button>
        ))}
      </div>
      <DialogFooter className="mt-0">
        <Button type="button" variant="outline" onClick={onDone} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!valid}>
          Save discount
        </Button>
      </DialogFooter>
    </form>
  );
}
