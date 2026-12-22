'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BedDouble, Receipt } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap, useSettings } from '@/lib/queries';
import { fmtDateTime, fmtMoney } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/clinical-badges';
import { useNow } from '../../../labs/_components/use-now';
import type { PatientRecord } from '../use-patient';

export function StaysTab({ record }: { record: PatientRecord }) {
  const { can } = useOrg();
  const now = useNow();
  const settings = useSettings();
  const currency = settings.data?.currency ?? 'INR';
  const invoices = useQuery({
    queryKey: ['patient', record.patient!.id, 'invoices'],
    enabled: can.viewBilling,
    queryFn: async () =>
      unwrap(await getSupabase().from('invoices').select('id, number, status, total, admission_id, created_at').eq('patient_id', record.patient!.id).order('created_at', { ascending: false })),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Admissions</CardTitle>
        </CardHeader>
        <CardContent>
          {record.stays.length === 0 ? (
            <EmptyState icon={BedDouble} title="No admissions" />
          ) : (
            <ul className="grid gap-3">
              {record.stays.map((s) => {
                const days = Math.max(1, Math.ceil(((s.discharged_at ? new Date(s.discharged_at).getTime() : now) - new Date(s.admitted_at).getTime()) / 86_400_000));
                return (
                  <li key={s.id} className="rounded-lg border border-border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{s.diagnosis ?? s.reason ?? 'Admission'}</p>
                        <p className="text-xs text-muted-foreground">
                          {s.ward?.name ?? 'No ward'}{s.bed ? ` · ${s.bed.label}` : ''} · {s.attending?.full_name ?? 'No attending'}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {fmtDateTime(s.admitted_at)} → {s.discharged_at ? fmtDateTime(s.discharged_at) : 'present'} · {days} day{days === 1 ? '' : 's'}
                        </p>
                      </div>
                      <StatusBadge status={s.status} />
                    </div>
                    {s.discharge_summary && <p className="mt-3 rounded-md bg-muted/60 p-3 text-sm">{s.discharge_summary}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      {can.viewBilling && (
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Bills</CardTitle>
          </CardHeader>
          <CardContent>
            {!invoices.data?.length ? (
              <p className="text-sm text-muted-foreground">No invoices yet. A draft is created on discharge.</p>
            ) : (
              <ul className="grid gap-2">
                {invoices.data.map((i) => (
                  <li key={i.id}>
                    <Link href={`/app/billing/${i.id}`} className="flex items-center gap-3 rounded-lg border border-border p-3 transition hover:bg-muted/60">
                      <Receipt className="size-4 text-muted-foreground" />
                      <span className="flex-1">
                        <span className="block font-mono text-sm">{i.number}</span>
                        <span className="text-xs text-muted-foreground">{fmtMoney(i.total, currency)}</span>
                      </span>
                      <StatusBadge status={i.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
