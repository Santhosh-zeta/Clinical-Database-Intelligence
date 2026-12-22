'use client';

import { useDeferredValue, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { subDays } from 'date-fns';
import { Search } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { fmtDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { StatusBadge } from '@/components/app/clinical-badges';

export function BillStayDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        title="Bill a stay"
        description="Build a draft invoice from a stay's room days, medications and lab tests. Current inpatients get an interim bill you can refresh before discharge."
      >
        {open && <StayList onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function StayList({ onDone }: { onDone: () => void }) {
  const { orgId } = useOrg();
  const router = useRouter();
  const [term, setTerm] = useState('');
  const deferred = useDeferredValue(term);
  const [since] = useState(() => subDays(new Date(), 60).toISOString());

  const stays = useQuery({
    queryKey: ['billing', 'stays', orgId, since],
    enabled: !!orgId,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('admissions')
          .select('id, status, admitted_at, discharged_at, patient:patients(full_name, mrn), ward:wards(name), invoices(id, number, status)')
          .eq('organization_id', orgId!)
          .or(`status.eq.active,discharged_at.gte.${since}`)
          .order('admitted_at', { ascending: false })
          .limit(200),
      ),
  });

  const generate = useAction(
    async (admissionId: string) => unwrap(await getSupabase().rpc('generate_invoice', { p_admission: admissionId })) as string,
    {
      success: 'Invoice ready',
      invalidate: [['billing'], ['dashboard']],
      onSuccess: (invoiceId) => {
        onDone();
        router.push(`/app/billing/${invoiceId}`);
      },
    },
  );

  const t = deferred.trim().toLowerCase();
  const list = (stays.data ?? []).filter((s) => !t || (s.patient?.full_name ?? '').toLowerCase().includes(t) || (s.patient?.mrn ?? '').toLowerCase().includes(t));

  return (
    <div className="grid gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search patient or MRN" className="pl-9" aria-label="Search stays" autoFocus />
      </div>
      <div className="max-h-[50vh] overflow-y-auto rounded-lg border border-border scrollbar-thin">
        {stays.isLoading ? (
          <div className="grid gap-2 p-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : list.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">No current or recent stays{t ? ' match this search' : ''}.</p>
        ) : (
          <ul className="divide-y divide-border">
            {list.map((s) => {
              const bill = s.invoices.find((i) => i.status !== 'void');
              return (
                <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{s.patient?.full_name ?? 'Patient'}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {s.patient?.mrn} · {s.ward?.name ?? 'No ward'} · {fmtDate(s.admitted_at, 'dd MMM')}
                      {s.discharged_at ? ` – ${fmtDate(s.discharged_at, 'dd MMM')}` : ' – now'}
                    </p>
                  </div>
                  <StatusBadge status={s.status} className="hidden sm:inline-flex" />
                  {bill && <span className="hidden text-xs text-muted-foreground sm:inline">{bill.number}</span>}
                  {bill ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onDone();
                        router.push(`/app/billing/${bill.id}`);
                      }}
                    >
                      Open bill
                    </Button>
                  ) : (
                    <Button size="sm" loading={generate.isPending && generate.variables === s.id} disabled={generate.isPending} onClick={() => generate.mutate(s.id)}>
                      Create bill
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <DialogFooter className="mt-1">
        <Button variant="outline" onClick={onDone}>
          Close
        </Button>
      </DialogFooter>
    </div>
  );
}
