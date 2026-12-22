'use client';

import { useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap, useAction, useSettings } from '@/lib/queries';
import type { Row } from '@/lib/types';
import { fmtMoney } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { ErrorState } from '@/components/app/empty-state';
import { ReadOnlyNotice, SettingsSection } from './section';

const CURRENCIES = [
  { code: 'INR', label: 'Indian rupee (INR)' },
  { code: 'USD', label: 'US dollar (USD)' },
  { code: 'EUR', label: 'Euro (EUR)' },
  { code: 'GBP', label: 'British pound (GBP)' },
  { code: 'AED', label: 'UAE dirham (AED)' },
];

const SAMPLE = 10_000;

export function BillingTab() {
  const { data: raw, error } = useSettings();
  const data = raw as Row<'organization_settings'> | null | undefined;
  if (error) return <ErrorState error={error} />;
  if (!data) return <Skeleton className="h-64" />;
  return <BillingForm key={data.updated_at} currency={data.currency} taxRate={Number(data.tax_rate)} />;
}

function BillingForm({ currency: initialCurrency, taxRate: initialTax }: { currency: string; taxRate: number }) {
  const { orgId, can } = useOrg();
  const readOnly = !can.manageSettings;
  const [currency, setCurrency] = useState(initialCurrency);
  const [tax, setTax] = useState(String(initialTax));
  const taxNum = Math.min(100, Math.max(0, Number(tax) || 0));
  const known = CURRENCIES.some((c) => c.code === currency);

  const save = useAction(
    async () =>
      unwrap(
        await getSupabase()
          .from('organization_settings')
          .update({ currency, tax_rate: taxNum })
          .eq('organization_id', orgId!)
          .select('organization_id')
          .single(),
      ),
    { success: 'Billing settings saved', invalidate: [['settings']] },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <SettingsSection
        title="Billing defaults"
        description="Applied to new invoices. Existing invoices keep the currency and tax they were created with."
        footer={
          readOnly ? (
            <ReadOnlyNotice />
          ) : (
            <Button type="submit" loading={save.isPending}>
              Save billing settings
            </Button>
          )
        }
      >
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
          <Field label="Currency" htmlFor="billing-currency">
            <Select id="billing-currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {!known && <option value={currency}>{currency}</option>}
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tax rate" htmlFor="billing-tax" hint="Percentage added to the subtotal after discounts. Use 0 for tax-exempt care.">
            <div className="relative">
              <Input
                id="billing-tax"
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="0.01"
                required
                value={tax}
                onChange={(e) => setTax(e.target.value)}
                className="pr-8 tabular"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
            </div>
          </Field>
          <div className="rounded-lg border border-dashed border-border bg-muted/40 p-4 text-sm sm:col-span-2">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Preview</p>
            <dl className="mt-2 grid gap-1 tabular">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd>{fmtMoney(SAMPLE, currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Tax ({taxNum}%)</dt>
                <dd>{fmtMoney((SAMPLE * taxNum) / 100, currency)}</dd>
              </div>
              <div className="mt-1 flex justify-between border-t border-border pt-1 font-semibold">
                <dt>Total</dt>
                <dd>{fmtMoney(SAMPLE * (1 + taxNum / 100), currency)}</dd>
              </div>
            </dl>
          </div>
        </fieldset>
      </SettingsSection>
    </form>
  );
}
