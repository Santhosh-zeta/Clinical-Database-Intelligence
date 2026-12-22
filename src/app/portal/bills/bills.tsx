'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Printer, Receipt } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap } from '@/lib/queries';
import type { Patient } from '@/lib/types';
import { cn, fmtDate, fmtMoney, titleCase } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Logo } from '@/components/app/logo';
import { Skeleton } from '@/components/ui/misc';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { StatusBadge } from '@/components/app/clinical-badges';
import { PatientGate } from '../_components/patient';

export function PortalBills() {
  return <PatientGate>{(patient) => <Bills patient={patient} />}</PatientGate>;
}

function useBills(patientId: string) {
  return useQuery({
    queryKey: ['portal', 'bills', patientId],
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('invoices')
          .select('*, items:invoice_items(id, item_type, description, quantity, unit_price, total, created_at)')
          .eq('patient_id', patientId)
          .in('status', ['issued', 'paid'])
          .order('created_at', { ascending: false }),
      ),
  });
}

type Invoice = NonNullable<ReturnType<typeof useBills>['data']>[number];

function Bills({ patient }: { patient: Patient }) {
  const { data, isLoading, error } = useBills(patient.id);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [printing, setPrinting] = useState<string | null>(null);

  // Print only the chosen invoice: render it alone (expanded), then open the print dialog.
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done);
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);

  const due = (data ?? []).filter((i) => i.status === 'issued');
  const dueByCurrency = due.reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.currency]: (acc[i.currency] ?? 0) + Number(i.total) }), {});

  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="animate-fade-in">
      <div className={cn(printing && 'print:hidden')}>
        <PageHeader title="Your bills" description="Invoices issued for your care. For questions about a charge or to pay, please contact the billing desk." />
        {error && <ErrorState error={error} className="mb-6" />}

        {data && data.length > 0 && (
          <div className="mb-6 grid gap-3 sm:grid-cols-2">
            <Card className="p-4">
              <p className="text-xs font-medium text-muted-foreground">Amount due</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular">
                {due.length === 0
                  ? 'Nothing due'
                  : Object.entries(dueByCurrency)
                      .map(([c, v]) => fmtMoney(v, c))
                      .join(' + ')}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {due.length} unpaid invoice{due.length === 1 ? '' : 's'}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-muted-foreground">Paid invoices</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular">{data.length - due.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">Kept here for your records</p>
            </Card>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : !data?.length ? (
        <EmptyState icon={Receipt} title="No bills yet" description="When the hospital issues an invoice for your care, you'll be able to view and print it here." />
      ) : (
        <div className="grid gap-3">
          {data.map((inv) => (
            <InvoiceCard
              key={inv.id}
              invoice={inv}
              patient={patient}
              expanded={open.has(inv.id) || printing === inv.id}
              hiddenInPrint={!!printing && printing !== inv.id}
              onToggle={() => toggle(inv.id)}
              onPrint={() => setPrinting(inv.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function InvoiceCard({
  invoice,
  patient,
  expanded,
  hiddenInPrint,
  onToggle,
  onPrint,
}: {
  invoice: Invoice;
  patient: Patient;
  expanded: boolean;
  hiddenInPrint: boolean;
  onToggle: () => void;
  onPrint: () => void;
}) {
  const { org } = useOrg();
  const items = [...invoice.items].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const money = (v: number | string) => fmtMoney(v, invoice.currency);

  return (
    <Card className={cn('overflow-hidden print:border-0 print:shadow-none', hiddenInPrint && 'print:hidden')}>
      <div className="flex flex-wrap items-center gap-3 px-5 py-4 print:hidden">
        <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <Receipt className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-2 font-medium">
              {invoice.number} <StatusBadge status={invoice.status} />
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              Issued {fmtDate(invoice.issued_at ?? invoice.created_at)}
              {invoice.status === 'paid' ? ` · Paid ${fmtDate(invoice.paid_at)}` : invoice.due_at ? ` · Due ${fmtDate(invoice.due_at)}` : ''}
            </span>
          </span>
        </button>
        <span className="text-lg font-semibold tabular">{money(invoice.total)}</span>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={onPrint}>
            <Printer /> Print
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={onToggle} aria-label={expanded ? 'Hide details' : 'Show details'}>
            <ChevronDown className={cn('transition-transform', expanded && 'rotate-180')} />
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border px-5 py-5 print:border-0 print:p-0">
          <div className="mb-6 hidden items-start justify-between print:flex">
            <div>
              <Logo />
              <p className="mt-2 text-sm font-medium">{org?.name}</p>
            </div>
            <div className="text-right text-sm">
              <p className="text-lg font-semibold">Invoice {invoice.number}</p>
              <p>Issued {fmtDate(invoice.issued_at ?? invoice.created_at)}</p>
              <p>Status: {titleCase(invoice.status)}</p>
            </div>
          </div>
          <div className="mb-4 hidden text-sm print:block">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Billed to</p>
            <p className="font-medium">{patient.full_name}</p>
            <p className="font-mono text-xs">{patient.mrn}</p>
          </div>

          <div className="overflow-hidden rounded-lg border border-border">
            <Table>
              <THead>
                <tr className="bg-muted/50">
                  <TH>Description</TH>
                  <TH className="hidden sm:table-cell print:table-cell">Type</TH>
                  <TH className="text-right">Qty</TH>
                  <TH className="text-right">Unit price</TH>
                  <TH className="text-right">Amount</TH>
                </tr>
              </THead>
              <TBody>
                {items.length === 0 ? (
                  <TR>
                    <TD colSpan={5} className="py-6 text-center text-muted-foreground">
                      No line items on this invoice.
                    </TD>
                  </TR>
                ) : (
                  items.map((it) => (
                    <TR key={it.id} className="hover:bg-transparent">
                      <TD>{it.description}</TD>
                      <TD className="hidden text-muted-foreground sm:table-cell print:table-cell">{titleCase(it.item_type)}</TD>
                      <TD className="text-right tabular">{Number(it.quantity)}</TD>
                      <TD className="text-right tabular">{money(it.unit_price)}</TD>
                      <TD className="text-right tabular">{money(it.total ?? Number(it.quantity) * Number(it.unit_price))}</TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </div>

          <dl className="ml-auto mt-4 grid w-full max-w-xs gap-1 text-sm tabular">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd>{money(invoice.subtotal)}</dd>
            </div>
            {Number(invoice.discount) > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Discount</dt>
                <dd>−{money(invoice.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Tax</dt>
              <dd>{money(invoice.tax)}</dd>
            </div>
            <div className="mt-1 flex justify-between border-t border-border pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd>{money(invoice.total)}</dd>
            </div>
          </dl>
          {invoice.notes && <p className="mt-4 rounded-md bg-muted px-3 py-2 text-xs">{invoice.notes}</p>}
          <p className="mt-6 hidden text-xs text-muted-foreground print:block">Please contact the billing desk with any questions about this invoice.</p>
        </div>
      )}
    </Card>
  );
}
