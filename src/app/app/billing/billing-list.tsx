'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Banknote, FilePen, IndianRupee, Lock, Plus, Receipt, Search, Wallet } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useDashboardStats, unwrap } from '@/lib/queries';
import { cn, fmtDate, fmtMoney } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/clinical-badges';
import { useCurrency } from '../labs/_components/use-currency';
import { useNow } from '../labs/_components/use-now';
import { BillStayDialog } from './bill-stay-dialog';

const TABS = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'issued', label: 'Issued' },
  { value: 'paid', label: 'Paid' },
  { value: 'void', label: 'Void' },
] as const;
type Tab = (typeof TABS)[number]['value'];

export function BillingList() {
  const { can } = useOrg();
  if (!can.viewBilling) {
    return (
      <div className="animate-fade-in">
        <PageHeader title="Billing" />
        <EmptyState icon={Lock} title="Billing is restricted" description="Only administrators, doctors, head nurses and front-desk staff can see invoices. Ask an admin if you need access." />
      </div>
    );
  }
  return <Invoices />;
}

function Invoices() {
  const { orgId, can } = useOrg();
  const router = useRouter();
  const currency = useCurrency();
  const now = useNow();
  const stats = useDashboardStats();
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [billing, setBilling] = useState(false);

  const invoices = useQuery({
    queryKey: ['billing', 'invoices', orgId],
    enabled: !!orgId,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('invoices')
          .select('id, number, status, currency, total, created_at, issued_at, due_at, paid_at, patient_id, admission_id, patient:patients(id, full_name, mrn)')
          .eq('organization_id', orgId!)
          .order('created_at', { ascending: false })
          .limit(500),
      ),
  });

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { all: 0, draft: 0, issued: 0, paid: 0, void: 0 };
    for (const i of invoices.data ?? []) {
      c.all++;
      if (i.status in c) c[i.status as Tab]++;
    }
    return c;
  }, [invoices.data]);
  const overdue = useMemo(() => (invoices.data ?? []).filter((i) => i.status === 'issued' && i.due_at && new Date(i.due_at).getTime() < now).length, [invoices.data, now]);

  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    return (invoices.data ?? []).filter(
      (i) => (tab === 'all' || i.status === tab) && (!t || i.number.toLowerCase().includes(t) || (i.patient?.full_name ?? '').toLowerCase().includes(t) || (i.patient?.mrn ?? '').toLowerCase().includes(t)),
    );
  }, [invoices.data, tab, search]);

  const s = stats.data;
  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Billing"
        description="Invoices for every stay. Drafts are built from room days, medications and lab tests, then issued and settled here."
        actions={
          can.billing && (
            <Button onClick={() => setBilling(true)}>
              <Plus /> Bill a stay
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard loading={!s} label="Revenue (30 d)" value={s ? fmtMoney(s.revenue_30d, currency) : undefined} icon={currency === 'INR' ? IndianRupee : Banknote} tone="success" />
        <StatCard loading={!s} label="Outstanding" value={s ? fmtMoney(s.outstanding, currency) : undefined} icon={Wallet} tone="warning" hint="issued, not yet paid" />
        <StatCard loading={invoices.isLoading} label="Drafts" value={counts.draft} icon={FilePen} tone="info" hint="ready to review and issue" />
        <StatCard loading={invoices.isLoading} label="Overdue" value={overdue} icon={AlertCircle} tone="danger" hint="past the due date" />
      </div>

      <Card className="mt-6">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
            <TabsList>
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                  {!invoices.isLoading && <span className="rounded bg-muted px-1 tabular text-[10px] text-muted-foreground">{counts[t.value]}</span>}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="relative lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice, patient or MRN" className="pl-9" aria-label="Search invoices" />
          </div>
        </div>

        {invoices.error && <ErrorState error={invoices.error} className="m-4" />}

        {invoices.isLoading ? (
          <div className="grid gap-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            className="m-4"
            icon={Receipt}
            title={search ? 'No invoices match this search' : tab === 'all' ? 'No invoices yet' : `No ${tab} invoices`}
            description={search ? 'Try an invoice number or patient name.' : 'Invoices are created when a patient is discharged, or from a stay with Bill a stay.'}
            action={
              can.billing &&
              !search && (
                <Button size="sm" onClick={() => setBilling(true)}>
                  <Plus /> Bill a stay
                </Button>
              )
            }
          />
        ) : (
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH className="pl-4">Invoice</TH>
                <TH>Patient</TH>
                <TH className="hidden sm:table-cell">Created</TH>
                <TH className="hidden md:table-cell">Due / paid</TH>
                <TH>Status</TH>
                <TH className="pr-4 text-right">Total</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((i) => {
                const late = i.status === 'issued' && !!i.due_at && new Date(i.due_at).getTime() < now;
                return (
                  <TR key={i.id} className="cursor-pointer" onClick={() => router.push(`/app/billing/${i.id}`)}>
                    <TD className="pl-4">
                      <Link href={`/app/billing/${i.id}`} className="font-medium tabular hover:underline" onClick={(e) => e.stopPropagation()}>
                        {i.number}
                      </Link>
                      {!i.admission_id && <p className="text-xs text-muted-foreground">Outpatient</p>}
                    </TD>
                    <TD>
                      <p className="font-medium">{i.patient?.full_name ?? 'Patient'}</p>
                      <p className="text-xs text-muted-foreground">{i.patient?.mrn}</p>
                    </TD>
                    <TD className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">{fmtDate(i.created_at)}</TD>
                    <TD className={cn('hidden whitespace-nowrap md:table-cell', late ? 'font-medium text-danger' : 'text-muted-foreground')}>
                      {i.status === 'paid' ? `Paid ${fmtDate(i.paid_at)}` : i.status === 'issued' ? `Due ${fmtDate(i.due_at)}` : '—'}
                    </TD>
                    <TD>
                      <div className="flex items-center gap-1">
                        <StatusBadge status={i.status} />
                        {late && <Badge tone="danger">Overdue</Badge>}
                      </div>
                    </TD>
                    <TD className={cn('pr-4 text-right font-semibold tabular', i.status === 'void' && 'text-muted-foreground line-through')}>{fmtMoney(i.total, i.currency)}</TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      <BillStayDialog open={billing} onOpenChange={setBilling} />
    </div>
  );
}
