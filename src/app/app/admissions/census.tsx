'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { differenceInCalendarDays } from 'date-fns';
import { ArrowRightLeft, BedDouble, FileText, LogOut, MoreHorizontal, Plus, Search, UsersRound } from 'lucide-react';
import { useOrg } from '@/lib/org-context';
import { useActiveAdmissions, useWards } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import { age, cn, fmtDate, fmtDateTime, timeAgo } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { EwsBadge, StatusBadge } from '@/components/app/clinical-badges';
import { AdmitDialog } from './_components/admit-dialog';
import { DischargeDialog, TransferDialog } from './_components/row-dialogs';
import { useRecentDischarges, type CensusAdmission } from './_components/data';

type View = 'active' | 'discharged';

export function Census() {
  const { can } = useOrg();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [view, setView] = useState<View>('active');
  const [ward, setWard] = useState('');
  const [term, setTerm] = useState('');
  const [admitOpen, setAdmitOpen] = useState(false);
  const [transferring, setTransferring] = useState<CensusAdmission | null>(null);
  const [discharging, setDischarging] = useState<CensusAdmission | null>(null);

  const active = useActiveAdmissions();
  const discharged = useRecentDischarges(view === 'discharged');
  const wards = useWards();
  useLiveRefresh(['admissions', 'vitals', 'beds'], [['admissions'], ['beds']], 2500);

  const admitFromUrl = params.get('admit') === '1';
  const showAdmit = can.admit && (admitOpen || admitFromUrl);
  const closeAdmit = (open: boolean) => {
    if (open) return;
    setAdmitOpen(false);
    if (admitFromUrl) router.replace(pathname, { scroll: false });
  };

  const source = view === 'active' ? active : discharged;
  const rows = useMemo(() => {
    const t = term.trim().toLowerCase();
    return (source.data ?? []).filter(
      (a) =>
        (!ward || a.ward_id === ward) &&
        (!t || a.patient?.full_name.toLowerCase().includes(t) || a.patient?.mrn.toLowerCase().includes(t) || a.diagnosis?.toLowerCase().includes(t)),
    );
  }, [source.data, ward, term]);

  const filtered = !!ward || !!term.trim();

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Census"
        description="Every inpatient in your hospital, ranked by early-warning score."
        actions={
          can.admit && (
            <Button onClick={() => setAdmitOpen(true)}>
              <Plus /> Admit patient
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList>
            <TabsTrigger value="active">
              Active
              {active.data && <span className="rounded bg-muted px-1 text-[10px] tabular text-muted-foreground">{active.data.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="discharged">Discharged · 30 days</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search census" placeholder="Search name, MRN or diagnosis" value={term} onChange={(e) => setTerm(e.target.value)} className="pl-9" />
          </div>
          <Select aria-label="Filter by ward" value={ward} onChange={(e) => setWard(e.target.value)} className="sm:w-48">
            <option value="">All wards</option>
            {wards.data?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {source.error && <ErrorState error={source.error} className="mb-4" />}

      <Card className="overflow-hidden">
        {source.isLoading ? (
          <div className="grid gap-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        ) : !rows.length ? (
          filtered ? (
            <EmptyState
              className="m-4"
              icon={Search}
              title="No matching patients"
              description="Try another name or ward."
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setTerm('');
                    setWard('');
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : view === 'active' ? (
            <EmptyState
              className="m-4"
              icon={BedDouble}
              title="No inpatients right now"
              description="Admitted patients appear here with their bed, attending clinician and live NEWS2 score."
              action={
                can.admit && (
                  <Button size="sm" onClick={() => setAdmitOpen(true)}>
                    <Plus /> Admit patient
                  </Button>
                )
              }
            />
          ) : (
            <EmptyState className="m-4" icon={UsersRound} title="No discharges in the last 30 days" description="Completed stays will be listed here with their outcome and length of stay." />
          )
        ) : view === 'active' ? (
          <ActiveTable rows={rows} onTransfer={setTransferring} onDischarge={setDischarging} />
        ) : (
          <DischargedTable rows={rows} />
        )}
      </Card>

      {showAdmit && <AdmitDialog open onOpenChange={closeAdmit} />}
      <TransferDialog admission={transferring} onClose={() => setTransferring(null)} />
      <DischargeDialog admission={discharging} onClose={() => setDischarging(null)} />
    </div>
  );
}

function PatientCell({ a }: { a: CensusAdmission }) {
  return (
    <Link href={`/app/patients/${a.patient_id}`} className="group block min-w-0">
      <p className="truncate font-medium group-hover:underline">{a.patient?.full_name ?? 'Unknown patient'}</p>
      <p className="truncate text-xs text-muted-foreground">
        {a.patient?.mrn}
        <span className="md:hidden">
          {' '}
          · {age(a.patient?.date_of_birth)} y {sexLabel(a.patient?.gender)}
        </span>
      </p>
    </Link>
  );
}

function ActiveTable({ rows, onTransfer, onDischarge }: { rows: CensusAdmission[]; onTransfer: (a: CensusAdmission) => void; onDischarge: (a: CensusAdmission) => void }) {
  const { can } = useOrg();
  return (
    <Table>
      <THead>
        <TR className="hover:bg-transparent">
          <TH className="pl-4">Patient</TH>
          <TH className="hidden md:table-cell">Age / sex</TH>
          <TH>Ward · bed</TH>
          <TH className="hidden lg:table-cell">Attending</TH>
          <TH>NEWS2</TH>
          <TH className="hidden sm:table-cell">Admitted</TH>
          <TH className="hidden sm:table-cell">Last obs</TH>
          <TH className="w-10 pr-4">
            <span className="sr-only">Actions</span>
          </TH>
        </TR>
      </THead>
      <TBody>
        {rows.map((a) => (
          <TR key={a.id}>
            <TD className="max-w-56 pl-4">
              <PatientCell a={a} />
            </TD>
            <TD className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
              {age(a.patient?.date_of_birth)} y · {sexLabel(a.patient?.gender)}
            </TD>
            <TD className="whitespace-nowrap">
              {a.ward ? (
                <span>
                  {a.ward.name}
                  {a.bed && <span className="text-muted-foreground"> · {a.bed.label}</span>}
                </span>
              ) : (
                <span className="text-warning">Awaiting bed</span>
              )}
            </TD>
            <TD className="hidden max-w-44 truncate text-muted-foreground lg:table-cell">{a.attending?.full_name ?? '—'}</TD>
            <TD>
              <EwsBadge score={a.latest_ews_score} category={a.latest_ews_category} />
            </TD>
            <TD className="hidden whitespace-nowrap text-muted-foreground sm:table-cell" title={fmtDateTime(a.admitted_at)}>
              {timeAgo(a.admitted_at)}
            </TD>
            <TD className={cn('hidden whitespace-nowrap tabular sm:table-cell', isStale(a.last_vitals_at) ? 'text-warning' : 'text-muted-foreground')}>
              {a.last_vitals_at ? timeAgo(a.last_vitals_at) : 'None yet'}
            </TD>
            <TD className="pr-4">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${a.patient?.full_name ?? 'patient'}`}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuLabel className="truncate">{a.patient?.full_name}</DropdownMenuLabel>
                  <DropdownMenuItem asChild>
                    <Link href={`/app/patients/${a.patient_id}`}>
                      <FileText /> Open chart
                    </Link>
                  </DropdownMenuItem>
                  {(can.clinical || can.discharge) && <DropdownMenuSeparator />}
                  {can.clinical && (
                    <DropdownMenuItem onSelect={() => onTransfer(a)}>
                      <ArrowRightLeft /> {a.bed ? 'Transfer bed' : 'Assign bed'}
                    </DropdownMenuItem>
                  )}
                  {can.discharge && (
                    <DropdownMenuItem onSelect={() => onDischarge(a)} className="text-danger [&_svg]:text-danger">
                      <LogOut /> Discharge
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

function DischargedTable({ rows }: { rows: CensusAdmission[] }) {
  return (
    <Table>
      <THead>
        <TR className="hover:bg-transparent">
          <TH className="pl-4">Patient</TH>
          <TH className="hidden md:table-cell">Age / sex</TH>
          <TH>Last ward</TH>
          <TH className="hidden lg:table-cell">Attending</TH>
          <TH className="hidden sm:table-cell">Admitted</TH>
          <TH>Discharged</TH>
          <TH className="hidden sm:table-cell">Stay</TH>
          <TH className="pr-4">Outcome</TH>
        </TR>
      </THead>
      <TBody>
        {rows.map((a) => (
          <TR key={a.id}>
            <TD className="max-w-56 pl-4">
              <PatientCell a={a} />
            </TD>
            <TD className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
              {age(a.patient?.date_of_birth)} y · {sexLabel(a.patient?.gender)}
            </TD>
            <TD className="whitespace-nowrap text-muted-foreground">{a.ward?.name ?? '—'}</TD>
            <TD className="hidden max-w-44 truncate text-muted-foreground lg:table-cell">{a.attending?.full_name ?? '—'}</TD>
            <TD className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">{fmtDate(a.admitted_at)}</TD>
            <TD className="whitespace-nowrap" title={fmtDateTime(a.discharged_at)}>
              {timeAgo(a.discharged_at)}
            </TD>
            <TD className="hidden whitespace-nowrap tabular text-muted-foreground sm:table-cell">{stayLength(a.admitted_at, a.discharged_at)}</TD>
            <TD className="pr-4">
              <StatusBadge status={a.status} />
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

function sexLabel(gender?: string | null) {
  return gender ? gender[0].toUpperCase() : '—';
}

function isStale(ts: string | null) {
  return !ts || Date.now() - new Date(ts).getTime() > 4 * 3600_000;
}

function stayLength(from: string, to: string | null) {
  if (!to) return '—';
  const days = differenceInCalendarDays(new Date(to), new Date(from));
  return days < 1 ? '< 1 day' : `${days} day${days === 1 ? '' : 's'}`;
}
