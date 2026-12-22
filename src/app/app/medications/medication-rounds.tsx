'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlertTriangle, CheckCircle2, Clock, MoreHorizontal, Pause, Pill, Play, Search, Syringe, UsersRound, XCircle } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useWards, unwrap } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import { age, cn, fmtDateTime, timeAgo, titleCase } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/input';
import { Avatar, Skeleton, Tooltip } from '@/components/ui/misc';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/clinical-badges';
import { ConfirmDialog } from '../labs/_components/confirm-dialog';
import { useNow } from '../labs/_components/use-now';
import { RecordDoseDialog, type DoseTarget } from './record-dose-dialog';
import { dueState, type DueState } from './schedule';

const PRESCRIPTION_SELECT =
  'id, dose, frequency, route, status, notes, start_date, patient_id, medication:medications(id, name, generic_name, form), prescriber:profiles!prescriptions_prescribed_by_fkey(full_name), admission:admissions!inner(id, status, ward:wards(id, name), bed:beds(label)), patient:patients(id, full_name, mrn, date_of_birth, gender, allergies)';

async function fetchRounds(orgId: string) {
  return unwrap(
    await getSupabase()
      .from('prescriptions')
      .select(PRESCRIPTION_SELECT)
      .eq('organization_id', orgId)
      .in('status', ['active', 'on_hold'])
      .eq('admission.status', 'active')
      .order('created_at'),
  );
}

async function fetchAdministrations(orgId: string, ids: string[]) {
  return unwrap(
    await getSupabase()
      .from('medication_administrations')
      .select('id, prescription_id, status, dose_given, notes, administered_at, nurse:profiles!medication_administrations_administered_by_fkey(full_name)')
      .eq('organization_id', orgId)
      .in('prescription_id', ids)
      .order('administered_at', { ascending: false })
      .limit(2000),
  );
}

type RoundRow = Awaited<ReturnType<typeof fetchRounds>>[number];
type Administration = Awaited<ReturnType<typeof fetchAdministrations>>[number];
type PatientGroup = { patient: NonNullable<RoundRow['patient']>; ward: string | null; bed: string | null; rows: RoundRow[] };

type Change = { id: string; status: 'active' | 'on_hold' | 'completed' | 'cancelled'; name: string };

export function MedicationRounds() {
  const { orgId, can } = useOrg();
  const wards = useWards();
  const now = useNow();
  const [wardId, setWardId] = useState('');
  const [search, setSearch] = useState('');
  const [recording, setRecording] = useState<DoseTarget | null>(null);
  const [confirm, setConfirm] = useState<Change | null>(null);

  useLiveRefresh(['admissions'], [['mar']]);

  const prescriptions = useQuery({
    queryKey: ['mar', 'prescriptions', orgId],
    enabled: !!orgId,
    refetchInterval: 60_000,
    queryFn: () => fetchRounds(orgId!),
  });

  const ids = useMemo(() => (prescriptions.data ?? []).map((p) => p.id), [prescriptions.data]);
  const administrations = useQuery({
    queryKey: ['mar', 'administrations', orgId, ids],
    enabled: !!orgId && ids.length > 0,
    refetchInterval: 60_000,
    queryFn: () => fetchAdministrations(orgId!, ids),
  });

  const latest = useMemo(() => {
    const map = new Map<string, Administration>();
    for (const a of administrations.data ?? []) if (!map.has(a.prescription_id)) map.set(a.prescription_id, a);
    return map;
  }, [administrations.data]);

  const givenToday = useMemo(() => {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return (administrations.data ?? []).filter((a) => a.status === 'given' && new Date(a.administered_at).getTime() >= start.getTime()).length;
  }, [administrations.data, now]);

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    const byPatient = new Map<string, PatientGroup>();
    for (const p of prescriptions.data ?? []) {
      if (!p.patient) continue;
      if (wardId && p.admission?.ward?.id !== wardId) continue;
      if (term && !p.patient.full_name.toLowerCase().includes(term) && !p.patient.mrn.toLowerCase().includes(term) && !(p.medication?.name ?? '').toLowerCase().includes(term)) continue;
      const g = byPatient.get(p.patient.id) ?? { patient: p.patient, ward: p.admission?.ward?.name ?? null, bed: p.admission?.bed?.label ?? null, rows: [] };
      g.rows.push(p);
      byPatient.set(p.patient.id, g);
    }
    return [...byPatient.values()].sort(
      (a, b) => (a.ward ?? '').localeCompare(b.ward ?? '') || (a.bed ?? '').localeCompare(b.bed ?? '', undefined, { numeric: true }) || a.patient.full_name.localeCompare(b.patient.full_name),
    );
  }, [prescriptions.data, wardId, search]);

  const dueCounts = useMemo(() => {
    let due = 0;
    let overdue = 0;
    for (const g of groups)
      for (const p of g.rows) {
        if (p.status !== 'active') continue;
        const s = dueState(p.frequency, latest.get(p.id)?.administered_at ?? null, now);
        if (s.kind === 'due') due++;
        if (s.kind === 'overdue') overdue++;
      }
    return { due, overdue };
  }, [groups, latest, now]);

  const change = useAction(
    async (c: Change) => {
      const patch = c.status === 'completed' || c.status === 'cancelled' ? { status: c.status, end_date: format(new Date(), 'yyyy-MM-dd') } : { status: c.status };
      unwrap(await getSupabase().from('prescriptions').update(patch).eq('id', c.id).eq('organization_id', orgId!).select('id').single());
    },
    {
      success: 'Prescription updated',
      invalidate: [['mar'], ['prescriptions'], ['patients']],
      onSuccess: () => setConfirm(null),
    },
  );

  const loading = prescriptions.isLoading || (ids.length > 0 && administrations.isLoading);
  const orders = groups.reduce((n, g) => n + g.rows.length, 0);

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Medication rounds"
        description="Active prescriptions for every inpatient. Record each dose as it is given, held or refused."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard loading={loading} label="Patients on rounds" value={groups.length} icon={UsersRound} />
        <StatCard loading={loading} label="Active orders" value={orders} icon={Pill} tone="info" />
        <StatCard
          loading={loading}
          label="Due now"
          value={dueCounts.due + dueCounts.overdue}
          icon={Clock}
          tone="warning"
          hint={dueCounts.overdue ? <span className="font-medium text-danger">{dueCounts.overdue} overdue</span> : 'none overdue'}
        />
        <StatCard loading={loading} label="Doses given today" value={givenToday} icon={CheckCircle2} tone="success" />
      </div>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search patient, MRN or medication" className="pl-9" aria-label="Search rounds" />
        </div>
        <Select value={wardId} onChange={(e) => setWardId(e.target.value)} className="sm:w-56" aria-label="Filter by ward">
          <option value="">All wards</option>
          {wards.data?.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </Select>
      </div>

      {prescriptions.error && <ErrorState error={prescriptions.error} className="mt-4" />}

      <div className="mt-4 grid gap-4">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)
        ) : groups.length === 0 ? (
          <EmptyState
            icon={Pill}
            title={search || wardId ? 'Nothing matches these filters' : 'No active prescriptions'}
            description={
              search || wardId
                ? 'Try another ward or clear the search.'
                : 'Prescriptions written for admitted patients appear here, grouped by bed, ready for the next round.'
            }
            action={
              search || wardId ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setWardId('');
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Button size="sm" asChild>
                  <Link href="/app/admissions">Open census</Link>
                </Button>
              )
            }
          />
        ) : (
          groups.map((g) => (
            <Card key={g.patient.id} className="overflow-hidden">
              <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/30 px-4 py-3">
                <Avatar name={g.patient.full_name} />
                <div className="min-w-0 flex-1">
                  <Link href={`/app/patients/${g.patient.id}`} className="block truncate text-sm font-semibold hover:underline">
                    {g.patient.full_name}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {g.patient.mrn} · {age(g.patient.date_of_birth)} y · {titleCase(g.patient.gender)} · {g.ward ?? 'No ward'}
                    {g.bed ? ` · Bed ${g.bed}` : ''}
                  </p>
                </div>
                {hasAllergy(g.patient.allergies) ? (
                  <Badge tone="danger" className="py-1">
                    <AlertTriangle /> Allergy: {g.patient.allergies}
                  </Badge>
                ) : (
                  <Badge className="py-1">No known allergies</Badge>
                )}
              </div>
              <ul className="divide-y divide-border">
                {g.rows.map((p) => {
                  const last = latest.get(p.id);
                  const due: DueState = p.status === 'on_hold' ? { kind: 'held' } : dueState(p.frequency, last?.administered_at ?? null, now);
                  return (
                    <li key={p.id} className={cn('grid gap-3 px-4 py-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] md:items-center', p.status === 'on_hold' && 'opacity-70')}>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium">{p.medication?.name ?? 'Medication'}</p>
                          {p.status === 'on_hold' && <StatusBadge status="on_hold" />}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">{p.dose}</span> · {p.route} · {p.frequency}
                          {p.medication?.generic_name ? ` · ${p.medication.generic_name}` : ''}
                        </p>
                        {p.notes && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{p.notes}</p>}
                      </div>
                      <div className="text-xs">
                        <p className="text-muted-foreground">Prescriber</p>
                        <p className="truncate font-medium">{p.prescriber?.full_name ?? '—'}</p>
                      </div>
                      <div className="min-w-0 text-xs">
                        <div className="flex items-center gap-2">
                          <DueChip due={due} />
                        </div>
                        {last ? (
                          <Tooltip content={`${fmtDateTime(last.administered_at)}${last.notes ? ` · ${last.notes}` : ''}`}>
                            <p className="mt-1 truncate text-muted-foreground">
                              {titleCase(last.status)} {last.dose_given} {timeAgo(last.administered_at)}
                              {last.nurse?.full_name ? ` by ${last.nurse.full_name}` : ''}
                            </p>
                          </Tooltip>
                        ) : (
                          <p className="mt-1 text-muted-foreground">Not given yet</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 md:justify-end">
                        {can.clinical && p.status === 'active' && (
                          <Button
                            size="sm"
                            variant={due.kind === 'due' || due.kind === 'overdue' ? 'default' : 'outline'}
                            onClick={() =>
                              setRecording({
                                prescriptionId: p.id,
                                patientId: p.patient_id,
                                medication: p.medication?.name ?? 'Medication',
                                dose: p.dose,
                                route: p.route,
                                frequency: p.frequency,
                                patientName: g.patient.full_name,
                                allergies: hasAllergy(g.patient.allergies) ? g.patient.allergies : null,
                              })
                            }
                          >
                            <Syringe /> Record
                          </Button>
                        )}
                        {can.updatePrescriptions && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label={`Manage ${p.medication?.name ?? 'prescription'}`}>
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                              <DropdownMenuLabel>Prescription</DropdownMenuLabel>
                              {p.status === 'active' ? (
                                <DropdownMenuItem onSelect={() => change.mutate({ id: p.id, status: 'on_hold', name: p.medication?.name ?? '' })}>
                                  <Pause /> Put on hold
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem onSelect={() => change.mutate({ id: p.id, status: 'active', name: p.medication?.name ?? '' })}>
                                  <Play /> Resume
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onSelect={() => setConfirm({ id: p.id, status: 'completed', name: p.medication?.name ?? 'this medication' })}>
                                <CheckCircle2 /> Mark course complete
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-danger [&_svg]:text-danger"
                                onSelect={() => setConfirm({ id: p.id, status: 'cancelled', name: p.medication?.name ?? 'this medication' })}
                              >
                                <XCircle /> Cancel prescription
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))
        )}
      </div>

      <RecordDoseDialog target={recording} onClose={() => setRecording(null)} />

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.status === 'cancelled' ? `Cancel ${confirm.name}?` : `Complete ${confirm?.name ?? ''}?`}
        description={
          confirm?.status === 'cancelled'
            ? 'The order is stopped and removed from rounds. It stays on the patient record as cancelled.'
            : 'The course is marked finished today and comes off the round.'
        }
        confirmLabel={confirm?.status === 'cancelled' ? 'Cancel prescription' : 'Mark complete'}
        tone={confirm?.status === 'cancelled' ? 'danger' : 'default'}
        pending={change.isPending}
        onConfirm={() => confirm && change.mutate(confirm)}
      />
    </div>
  );
}

function hasAllergy(allergies: string | null): allergies is string {
  return !!allergies && !/^(none|nil|nkda|nka|no known.*)$/i.test(allergies.trim());
}

function DueChip({ due }: { due: DueState }) {
  switch (due.kind) {
    case 'overdue':
      return <Badge tone="danger">Overdue</Badge>;
    case 'due':
      return <Badge tone="warning">Due now</Badge>;
    case 'ok':
      return <Badge tone="success">Next {timeAgo(new Date(due.next))}</Badge>;
    case 'prn':
      return <Badge tone="info">As needed</Badge>;
    case 'done':
      return <Badge tone="success">Given</Badge>;
    case 'held':
      return <Badge tone="warning">Held by prescriber</Badge>;
    default:
      return <Badge>Per schedule</Badge>;
  }
}
