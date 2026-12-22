'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { addDays } from 'date-fns';
import { ArrowLeft, Ban, BadgeCheck, MoreHorizontal, Percent, Plus, Printer, RefreshCw, Receipt, Send, Trash2 } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useSettings, unwrap } from '@/lib/queries';
import type { Row } from '@/lib/types';
import { age, fmtDate, fmtMoney, titleCase } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, Skeleton } from '@/components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/clinical-badges';
import { ConfirmDialog } from '../../labs/_components/confirm-dialog';
import { AddItemDialog, DiscountDialog, itemLabel, recalculate } from './invoice-dialogs';

const INVOICE_SELECT =
  '*, patient:patients(id, full_name, mrn, date_of_birth, gender, phone, email, address), admission:admissions(id, status, admitted_at, discharged_at, ward:wards(name), bed:beds(label))';

async function fetchInvoice(orgId: string, id: string) {
  const { data, error } = await getSupabase().from('invoices').select(INVOICE_SELECT).eq('organization_id', orgId).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
type Invoice = NonNullable<Awaited<ReturnType<typeof fetchInvoice>>>;

type Confirm = 'issue' | 'paid' | 'void' | 'regenerate';

export function InvoiceDetail() {
  const { id } = useParams<{ id: string }>();
  const { orgId, can, org } = useOrg();
  const invoice = useQuery({ queryKey: ['billing', 'invoice', id], enabled: !!orgId && !!id, queryFn: () => fetchInvoice(orgId!, id) });
  const items = useQuery({
    queryKey: ['billing', 'items', id],
    enabled: !!orgId && !!id,
    queryFn: async () =>
      unwrap(await getSupabase().from('invoice_items').select('*').eq('organization_id', orgId!).eq('invoice_id', id).order('item_type').order('created_at')),
  });
  const settings = useSettings().data as Row<'organization_settings'> | null | undefined;

  if (!can.viewBilling) {
    return <EmptyState icon={Receipt} title="Billing is restricted" description="Ask an administrator if you need access to invoices." className="animate-fade-in" />;
  }
  if (invoice.error) return <ErrorState error={invoice.error} />;
  if (invoice.isLoading || !orgId) return <InvoiceSkeleton />;
  if (!invoice.data) {
    return (
      <EmptyState
        className="animate-fade-in"
        icon={Receipt}
        title="Invoice not found"
        description="It may have been removed, or it belongs to another organization."
        action={
          <Button size="sm" variant="outline" asChild>
            <Link href="/app/billing">Back to billing</Link>
          </Button>
        }
      />
    );
  }
  return <InvoiceView invoice={invoice.data} items={items.data ?? []} itemsLoading={items.isLoading} orgName={org?.name ?? 'Hospital'} orgLogo={org?.logo_url ?? null} taxRate={Number(settings?.tax_rate ?? 0)} />;
}

function InvoiceView({
  invoice: inv,
  items,
  itemsLoading,
  orgName,
  orgLogo,
  taxRate,
}: {
  invoice: Invoice;
  items: Row<'invoice_items'>[];
  itemsLoading: boolean;
  orgName: string;
  orgLogo: string | null;
  taxRate: number;
}) {
  const { orgId, can } = useOrg();
  const [adding, setAdding] = useState(false);
  const [discounting, setDiscounting] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const currency = inv.currency;
  const editable = can.billing && inv.status === 'draft';
  const keys = [['billing'], ['dashboard'], ['patients']];

  const transition = useAction(
    async (action: Confirm) => {
      const sb = getSupabase();
      if (action === 'regenerate') {
        if (!inv.admission_id) throw new Error('This invoice is not linked to a stay');
        unwrap(await sb.rpc('generate_invoice', { p_admission: inv.admission_id }));
        return action;
      }
      const now = new Date();
      const patch =
        action === 'issue'
          ? { status: 'issued', issued_at: now.toISOString(), due_at: addDays(now, 14).toISOString() }
          : action === 'paid'
            ? { status: 'paid', paid_at: now.toISOString() }
            : { status: 'void' };
      unwrap(await sb.from('invoices').update(patch).eq('id', inv.id).eq('organization_id', orgId!).select('id').single());
      return action;
    },
    {
      success: (a) => ({ issue: 'Invoice issued', paid: 'Payment recorded', void: 'Invoice voided', regenerate: 'Invoice rebuilt from the stay' })[a],
      invalidate: keys,
      onSuccess: () => setConfirm(null),
    },
  );

  const removeItem = useAction(
    async (itemId: string) => {
      unwrap(await getSupabase().from('invoice_items').delete().eq('id', itemId).eq('organization_id', orgId!).select('id'));
      await recalculate(inv.id);
    },
    { success: 'Line item removed', invalidate: keys },
  );

  const stay = inv.admission;
  const confirmCopy: Record<Confirm, { title: string; description: string; label: string; danger?: boolean }> = {
    issue: {
      title: `Issue ${inv.number}?`,
      description: `The invoice is locked for editing and becomes visible to the patient, due in 14 days. Total ${fmtMoney(inv.total, currency)}.`,
      label: 'Issue invoice',
    },
    paid: { title: `Mark ${inv.number} as paid?`, description: `Records full payment of ${fmtMoney(inv.total, currency)} today.`, label: 'Mark paid' },
    void: { title: `Void ${inv.number}?`, description: 'A voided invoice stays on record but no longer counts as owed. This cannot be undone.', label: 'Void invoice', danger: true },
    regenerate: {
      title: 'Rebuild from the stay?',
      description: 'All line items are replaced with the current room days, medications and lab tests for this stay. Items you added by hand are removed. The discount is kept.',
      label: 'Rebuild invoice',
      danger: true,
    },
  };

  return (
    <div className="animate-fade-in">
      <div className="no-print mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Button variant="ghost" size="icon-sm" asChild>
            <Link href="/app/billing" aria-label="Back to billing">
              <ArrowLeft />
            </Link>
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight tabular">{inv.number}</h1>
              <StatusBadge status={inv.status} />
            </div>
            <p className="truncate text-sm text-muted-foreground">
              {inv.patient?.full_name ?? 'Patient'} · {fmtMoney(inv.total, currency)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {editable && (
            <>
              <Button variant="outline" onClick={() => setAdding(true)}>
                <Plus /> Add item
              </Button>
              <Button variant="outline" onClick={() => setDiscounting(true)}>
                <Percent /> Discount
              </Button>
            </>
          )}
          <Button variant="outline" onClick={() => window.print()}>
            <Printer /> Print
          </Button>
          {editable && (
            <Button onClick={() => setConfirm('issue')} disabled={!items.length}>
              <Send /> Issue
            </Button>
          )}
          {can.billing && inv.status === 'issued' && (
            <Button onClick={() => setConfirm('paid')}>
              <BadgeCheck /> Mark paid
            </Button>
          )}
          {can.billing && (inv.status === 'draft' || inv.status === 'issued') && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More invoice actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {editable && inv.admission_id && (
                  <DropdownMenuItem onSelect={() => setConfirm('regenerate')}>
                    <RefreshCw /> Rebuild from stay
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="text-danger [&_svg]:text-danger" onSelect={() => setConfirm('void')}>
                  <Ban /> Void invoice
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      <Card className="mx-auto max-w-4xl p-6 sm:p-10 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-col gap-6 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3">
            <Avatar name={orgName} src={orgLogo} className="size-11 rounded-lg text-sm" />
            <div>
              <p className="text-base font-semibold">{orgName}</p>
              <p className="text-xs text-muted-foreground">Patient billing</p>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{inv.status === 'draft' ? 'Draft invoice' : 'Invoice'}</p>
            <p className="mt-1 text-2xl font-semibold tabular">{inv.number}</p>
            <div className="mt-2 sm:flex sm:justify-end">
              <StatusBadge status={inv.status} />
            </div>
          </div>
        </header>

        <section className="grid gap-6 py-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Billed to</p>
            <p className="mt-2 font-semibold">{inv.patient?.full_name ?? 'Patient'}</p>
            {inv.patient && (
              <div className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                <p>
                  MRN {inv.patient.mrn} · {age(inv.patient.date_of_birth)} y · {titleCase(inv.patient.gender)}
                </p>
                {inv.patient.address && <p>{inv.patient.address}</p>}
                {(inv.patient.phone || inv.patient.email) && <p>{[inv.patient.phone, inv.patient.email].filter(Boolean).join(' · ')}</p>}
              </div>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:justify-self-end">
            <Meta label="Created" value={fmtDate(inv.created_at)} />
            <Meta label="Issued" value={fmtDate(inv.issued_at)} />
            <Meta label="Due" value={fmtDate(inv.due_at)} />
            <Meta label="Paid" value={fmtDate(inv.paid_at)} />
            {stay && (
              <>
                <Meta label="Stay" value={`${fmtDate(stay.admitted_at, 'dd MMM')} – ${stay.discharged_at ? fmtDate(stay.discharged_at, 'dd MMM yyyy') : 'ongoing'}`} />
                <Meta label="Ward" value={[stay.ward?.name, stay.bed?.label && `Bed ${stay.bed.label}`].filter(Boolean).join(' · ') || '—'} />
              </>
            )}
          </dl>
        </section>

        <div className="overflow-hidden rounded-lg border border-border">
          {itemsLoading ? (
            <div className="grid gap-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-9" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              No line items yet.
              {editable && (
                <div className="no-print mt-3">
                  <Button size="sm" onClick={() => setAdding(true)}>
                    <Plus /> Add item
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <Table>
              <THead className="bg-muted/40">
                <TR className="hover:bg-transparent">
                  <TH>Description</TH>
                  <TH className="hidden sm:table-cell print:table-cell">Type</TH>
                  <TH className="text-right">Qty</TH>
                  <TH className="text-right">Unit price</TH>
                  <TH className="text-right">Amount</TH>
                  {editable && <TH className="no-print w-10" />}
                </TR>
              </THead>
              <TBody>
                {items.map((it) => (
                  <TR key={it.id}>
                    <TD className="font-medium">{it.description}</TD>
                    <TD className="hidden text-muted-foreground sm:table-cell print:table-cell">{itemLabel(it.item_type)}</TD>
                    <TD className="text-right tabular">{Number(it.quantity)}</TD>
                    <TD className="text-right tabular">{fmtMoney(it.unit_price, currency)}</TD>
                    <TD className="text-right font-medium tabular">{fmtMoney(it.total, currency)}</TD>
                    {editable && (
                      <TD className="no-print px-1 text-right">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => removeItem.mutate(it.id)}
                          loading={removeItem.isPending && removeItem.variables === it.id}
                          disabled={removeItem.isPending}
                          aria-label={`Remove ${it.description}`}
                        >
                          {!(removeItem.isPending && removeItem.variables === it.id) && <Trash2 />}
                        </Button>
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>

        <section className="mt-6 flex flex-col gap-6 sm:flex-row sm:justify-between">
          <div className="max-w-sm text-sm text-muted-foreground">
            {inv.notes ? <p className="whitespace-pre-line">{inv.notes}</p> : <p>Thank you for choosing {orgName}. Please quote the invoice number with your payment.</p>}
          </div>
          <dl className="grid w-full max-w-xs gap-2 text-sm sm:ml-auto">
            <TotalRow label="Subtotal" value={fmtMoney(inv.subtotal, currency)} />
            <TotalRow
              label={
                <span className="flex items-center gap-1">
                  Discount
                  {editable && (
                    <button type="button" onClick={() => setDiscounting(true)} className="no-print text-xs font-medium text-primary hover:underline">
                      Edit
                    </button>
                  )}
                </span>
              }
              value={Number(inv.discount) ? `− ${fmtMoney(inv.discount, currency)}` : fmtMoney(0, currency)}
            />
            <TotalRow label={`Tax${taxRate ? ` (${taxRate}%)` : ''}`} value={fmtMoney(inv.tax, currency)} />
            <div className="my-1 h-px bg-border" />
            <TotalRow label={<span className="text-base font-semibold text-foreground">Total</span>} value={<span className="text-lg font-semibold">{fmtMoney(inv.total, currency)}</span>} />
            {inv.status === 'paid' && <p className="text-right text-xs font-medium text-success">Paid in full on {fmtDate(inv.paid_at)}</p>}
          </dl>
        </section>
      </Card>

      {editable && (
        <>
          <AddItemDialog open={adding} onOpenChange={setAdding} invoiceId={inv.id} currency={currency} />
          <DiscountDialog open={discounting} onOpenChange={setDiscounting} invoiceId={inv.id} subtotal={Number(inv.subtotal)} discount={Number(inv.discount)} currency={currency} />
        </>
      )}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm ? confirmCopy[confirm].title : ''}
        description={confirm ? confirmCopy[confirm].description : ''}
        confirmLabel={confirm ? confirmCopy[confirm].label : ''}
        tone={confirm && confirmCopy[confirm].danger ? 'danger' : 'default'}
        pending={transition.isPending}
        onConfirm={() => confirm && transition.mutate(confirm)}
      />
    </div>
  );
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function TotalRow({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right tabular">{value}</dd>
    </div>
  );
}

function InvoiceSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-12 w-72" />
      <Skeleton className="mx-auto h-[560px] w-full max-w-4xl rounded-xl" />
    </div>
  );
}
