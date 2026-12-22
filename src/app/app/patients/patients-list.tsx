'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useDeferredValue, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ChevronLeft, ChevronRight, Search, UserPlus, UsersRound } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap } from '@/lib/queries';
import { age, cn, fmtDate, titleCase } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Avatar, Skeleton } from '@/components/ui/misc';
import { Badge } from '@/components/ui/badge';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { EwsBadge } from '@/components/app/clinical-badges';
import { PatientFormDialog } from './_components/patient-form';

const PAGE = 25;
type Filter = 'all' | 'inpatients' | 'outpatients';

export function PatientsList() {
  const { orgId, can } = useOrg();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [term, setTerm] = useState('');
  const q = useDeferredValue(term.trim());
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const creating = params.get('new') === '1';

  const setCreating = (open: boolean) => {
    const next = new URLSearchParams(params.toString());
    if (open) next.set('new', '1');
    else next.delete('new');
    router.replace(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false });
  };

  const { data, isLoading, error, isPlaceholderData } = useQuery({
    queryKey: ['patients', 'list', orgId, q, filter, page],
    enabled: !!orgId,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const supabase = getSupabase();
      const select =
        filter === 'inpatients'
          ? '*, admissions!inner(id, status, latest_ews_score, latest_ews_category, ward:wards(name), bed:beds(label))'
          : '*, admissions(id, status, latest_ews_score, latest_ews_category, ward:wards(name), bed:beds(label))';
      let query = supabase
        .from('patients')
        .select(select, { count: 'exact' })
        .eq('organization_id', orgId!)
        .order('full_name')
        .range(page * PAGE, page * PAGE + PAGE - 1);
      // only the current stay is embedded; with !inner this also restricts the list to inpatients
      query = query.eq('admissions.status', 'active');
      const term = q.replace(/[%,()]/g, ' ');
      if (term) query = query.or(`full_name.ilike.%${term}%,mrn.ilike.%${term}%,phone.ilike.%${term}%`);
      const res = await query;
      const rows = unwrap(res) as unknown as PatientRow[];
      const filtered = filter === 'outpatients' ? rows.filter((r) => r.admissions.length === 0) : rows;
      return { rows: filtered, count: res.count ?? 0 };
    },
  });

  const pages = Math.max(1, Math.ceil((data?.count ?? 0) / PAGE));

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Patients"
        description="Every person registered with your organization, with their current stay at a glance."
        actions={
          can.registerPatients && (
            <Button onClick={() => setCreating(true)}>
              <UserPlus /> Register patient
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={term}
              onChange={(e) => {
                setTerm(e.target.value);
                setPage(0);
              }}
              placeholder="Search name, MRN or phone"
              className="pl-9"
              aria-label="Search patients"
            />
          </div>
          <Tabs
            value={filter}
            onValueChange={(v) => {
              setFilter(v as Filter);
              setPage(0);
            }}
          >
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="inpatients">Inpatients</TabsTrigger>
              <TabsTrigger value="outpatients">Outpatients</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {error ? (
          <ErrorState error={error} className="m-4" />
        ) : isLoading ? (
          <div className="grid gap-2 p-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
        ) : !data?.rows.length ? (
          <EmptyState
            className="m-4"
            icon={UsersRound}
            title={q ? 'No patients match your search' : 'No patients yet'}
            description={q ? 'Try a different name or MRN.' : 'Register your first patient to start building their record.'}
            action={!q && can.registerPatients ? <Button size="sm" onClick={() => setCreating(true)}>Register patient</Button> : undefined}
          />
        ) : (
          <div className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}>
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Patient</TH>
                  <TH>Age / sex</TH>
                  <TH className="hidden md:table-cell">Blood</TH>
                  <TH className="hidden lg:table-cell">Phone</TH>
                  <TH>Status</TH>
                  <TH className="hidden md:table-cell">Registered</TH>
                </TR>
              </THead>
              <TBody>
                {data.rows.map((p) => {
                  const stay = p.admissions[0];
                  return (
                    <TR key={p.id} className="cursor-pointer" onClick={() => router.push(`/app/patients/${p.id}`)}>
                      <TD>
                        <Link href={`/app/patients/${p.id}`} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                          <Avatar name={p.full_name} />
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 truncate font-medium">
                              {p.full_name}
                              {p.allergies && (
                                <AlertCircle className="size-3.5 shrink-0 text-danger" aria-label={`Allergies: ${p.allergies}`} />
                              )}
                            </span>
                            <span className="block font-mono text-xs text-muted-foreground">{p.mrn}</span>
                          </span>
                        </Link>
                      </TD>
                      <TD className="whitespace-nowrap tabular">
                        {age(p.date_of_birth)} · {titleCase(p.gender)[0]}
                      </TD>
                      <TD className="hidden md:table-cell">{p.blood_group ?? '—'}</TD>
                      <TD className="hidden whitespace-nowrap lg:table-cell text-muted-foreground">{p.phone ?? '—'}</TD>
                      <TD>
                        {stay ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone="info">{stay.ward?.name ?? 'Inpatient'}{stay.bed ? ` · ${stay.bed.label}` : ''}</Badge>
                            <EwsBadge score={stay.latest_ews_score} category={stay.latest_ews_category} />
                          </div>
                        ) : (
                          <Badge>Outpatient</Badge>
                        )}
                      </TD>
                      <TD className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{fmtDate(p.created_at)}</TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            {filter !== 'outpatients' && pages > 1 && (
              <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
                <span className="text-muted-foreground">
                  Page {page + 1} of {pages} · {data.count} patients
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                    <ChevronLeft /> Previous
                  </Button>
                  <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
                    Next <ChevronRight />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {can.registerPatients && <PatientFormDialog open={creating} onOpenChange={setCreating} />}
    </div>
  );
}

type PatientRow = {
  id: string;
  full_name: string;
  mrn: string;
  date_of_birth: string;
  gender: string;
  blood_group: string | null;
  phone: string | null;
  allergies: string | null;
  created_at: string;
  admissions: {
    id: string;
    status: string;
    latest_ews_score: number | null;
    latest_ews_category: 'low' | 'medium' | 'high' | 'urgent' | null;
    ward: { name: string } | null;
    bed: { label: string } | null;
  }[];
};
