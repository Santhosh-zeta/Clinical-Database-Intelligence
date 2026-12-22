'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { BedDouble, BedSingle, Building2, CheckCircle2, MoreHorizontal, Pencil, Plus, Sparkles, Wrench } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useActiveAdmissions, useSettings, useWards, unwrap } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import type { Enum, Row } from '@/lib/types';
import { cn, fmtMoney } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown';
import { Skeleton, Tooltip } from '@/components/ui/misc';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { AddBedDialog, AddWardDialog, EditWardDialog, wardTypeLabel, type WardSummary } from './_components/ward-dialogs';

type BedStatus = Enum<'bed_status'>;
type Ward = NonNullable<ReturnType<typeof useWards>['data']>[number];
type Bed = Ward['beds'][number];
type Occupant = { patientId: string; name: string; ews: number | null; category: Enum<'ews_category'> | null };

const STATUS_STYLE: Record<BedStatus, { chip: string; bar: string; label: string }> = {
  available: { chip: 'border-success/30 bg-success-soft text-success hover:border-success/60', bar: 'bg-success', label: 'Available' },
  occupied: { chip: 'border-info/30 bg-info-soft text-info hover:border-info/60', bar: 'bg-info', label: 'Occupied' },
  cleaning: { chip: 'border-warning/35 bg-warning-soft text-warning hover:border-warning/60', bar: 'bg-warning', label: 'Cleaning' },
  maintenance: { chip: 'border-border bg-muted text-muted-foreground hover:border-muted-foreground/40', bar: 'bg-muted-foreground/40', label: 'Maintenance' },
};
const ORDER: BedStatus[] = ['occupied', 'cleaning', 'maintenance', 'available'];

export function BedBoard() {
  const { can } = useOrg();
  const wards = useWards();
  const admissions = useActiveAdmissions();
  useLiveRefresh(['beds', 'admissions'], [['wards'], ['admissions'], ['beds']]);
  // unwrap() infers `null` for single-row queries, so restate the row type here.
  const currency = (useSettings().data as Row<'organization_settings'> | null | undefined)?.currency ?? 'INR';

  const [addWard, setAddWard] = useState(false);
  const [editing, setEditing] = useState<WardSummary | null>(null);
  const [addingBed, setAddingBed] = useState<WardSummary | null>(null);

  const occupants = useMemo(() => {
    const map = new Map<string, Occupant>();
    for (const a of admissions.data ?? []) {
      if (a.bed_id) map.set(a.bed_id, { patientId: a.patient_id, name: a.patient?.full_name ?? 'Patient', ews: a.latest_ews_score, category: a.latest_ews_category });
    }
    return map;
  }, [admissions.data]);

  const totals = useMemo(() => {
    const t: Record<BedStatus, number> & { total: number; icu: number } = { total: 0, icu: 0, available: 0, occupied: 0, cleaning: 0, maintenance: 0 };
    for (const w of wards.data ?? [])
      for (const b of w.beds) {
        t.total++;
        t[b.status]++;
        if (b.is_icu) t.icu++;
      }
    return t;
  }, [wards.data]);

  const loading = wards.isLoading;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Beds & wards"
        description="Real-time bed board. Beds vacated by a discharge or transfer go to cleaning until a clinician releases them."
        actions={
          can.manageFacility && (
            <Button onClick={() => setAddWard(true)}>
              <Plus /> Add ward
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard loading={loading} label="Total beds" value={totals.total} icon={BedDouble} hint={`${wards.data?.length ?? 0} wards · ${totals.icu} critical care`} />
        <StatCard
          loading={loading}
          label="Available"
          value={totals.available}
          icon={CheckCircle2}
          tone="success"
          hint={totals.total ? `${Math.round((totals.available / totals.total) * 100)}% free` : undefined}
        />
        <StatCard
          loading={loading}
          label="Occupied"
          value={totals.occupied}
          icon={BedSingle}
          tone="info"
          hint={totals.total ? `${Math.round((totals.occupied / totals.total) * 100)}% occupancy` : undefined}
        />
        <StatCard loading={loading} label="Cleaning" value={totals.cleaning} icon={Sparkles} tone="warning" hint={`${totals.maintenance} under maintenance`} />
      </div>

      <div className="mb-4 mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {(['available', 'occupied', 'cleaning', 'maintenance'] as BedStatus[]).map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={cn('size-2.5 rounded-sm', STATUS_STYLE[s].bar)} /> {STATUS_STYLE[s].label}
          </span>
        ))}
        {can.clinical && <span className="sm:ml-auto">Select a free bed to change its status.</span>}
      </div>

      {wards.error && <ErrorState error={wards.error} className="mb-4" />}

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-xl" />
          ))}
        </div>
      ) : !wards.data?.length ? (
        <EmptyState
          icon={Building2}
          title="No wards yet"
          description={can.manageFacility ? 'Add your first ward and its beds to start admitting patients.' : 'An administrator needs to set up wards and beds.'}
          action={
            can.manageFacility && (
              <Button size="sm" onClick={() => setAddWard(true)}>
                <Plus /> Add ward
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {wards.data.map((w) => (
            <WardCard key={w.id} ward={w} occupants={occupants} currency={currency} onEdit={() => setEditing(w)} onAddBed={() => setAddingBed(w)} />
          ))}
        </div>
      )}

      {can.manageFacility && (
        <>
          <AddWardDialog open={addWard} onOpenChange={setAddWard} />
          <EditWardDialog ward={editing} onClose={() => setEditing(null)} />
          <AddBedDialog ward={addingBed} onClose={() => setAddingBed(null)} />
        </>
      )}
    </div>
  );
}

function WardCard({
  ward,
  occupants,
  currency,
  onEdit,
  onAddBed,
}: {
  ward: Ward;
  occupants: Map<string, Occupant>;
  currency: string;
  onEdit: () => void;
  onAddBed: () => void;
}) {
  const { can } = useOrg();
  const counts = ORDER.map((s) => ({ s, n: ward.beds.filter((b) => b.status === s).length }));
  const total = ward.beds.length;
  const occupied = counts.find((c) => c.s === 'occupied')?.n ?? 0;
  const pct = total ? Math.round((occupied / total) * 100) : 0;

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="truncate text-base">{ward.name}</CardTitle>
            <Badge tone={ward.ward_type === 'icu' || ward.ward_type === 'cardiac' ? 'danger' : ward.ward_type === 'emergency' ? 'warning' : 'primary'}>
              {wardTypeLabel(ward.ward_type)}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {ward.floor ? `Floor ${ward.floor} · ` : ''}
            {fmtMoney(ward.price_per_day, currency)} / day
          </p>
        </div>
        <div className="flex items-start gap-3">
          <div className="text-right">
            <p className="text-lg font-semibold leading-none tabular">
              {occupied}
              <span className="text-sm font-normal text-muted-foreground">/{total}</span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">{pct}% occupied</p>
          </div>
          {can.manageFacility && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Manage ${ward.name}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={onAddBed}>
                  <Plus /> Add bed
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil /> Edit ward & price
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${occupied} of ${total} beds occupied`}>
          {total > 0 &&
            counts.map(({ s, n }) => (n ? <div key={s} className={cn('h-full transition-all', STATUS_STYLE[s].bar)} style={{ width: `${(n / total) * 100}%` }} /> : null))}
        </div>

        {total === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
            No beds in this ward yet.
            {can.manageFacility && (
              <Button size="sm" variant="outline" onClick={onAddBed}>
                <Plus /> Add bed
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2">
            {ward.beds.map((b) => (
              <BedChip key={b.id} bed={b} occupant={occupants.get(b.id)} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function BedChip({ bed, occupant }: { bed: Bed; occupant?: Occupant }) {
  const { can } = useOrg();
  const style = STATUS_STYLE[bed.status];
  const base = cn('flex h-14 w-full flex-col justify-center rounded-lg border px-2.5 text-left text-xs transition', style.chip);
  const head = (
    <span className="flex items-center justify-between gap-1 font-semibold">
      <span className="truncate">{bed.label}</span>
      {bed.is_icu && <span className="rounded bg-card/70 px-1 text-[9px] font-semibold uppercase tracking-wide">ICU</span>}
    </span>
  );

  const update = useAction(async (status: BedStatus) => unwrap(await getSupabase().from('beds').update({ status }).eq('id', bed.id)), {
    success: `Bed ${bed.label} updated`,
    invalidate: [['wards'], ['beds'], ['dashboard']],
  });

  if (bed.status === 'occupied') {
    if (!occupant) {
      return (
        <div className={base}>
          {head}
          <span className="truncate opacity-80">Occupied</span>
        </div>
      );
    }
    const risky = occupant.category === 'high' || occupant.category === 'urgent';
    return (
      <Tooltip content={`${occupant.name}${occupant.ews != null ? ` · NEWS2 ${occupant.ews}` : ''} — open chart`}>
        <Link href={`/app/patients/${occupant.patientId}`} className={cn(base, risky && 'border-danger/50 bg-danger-soft text-danger')}>
          {head}
          <span className="flex items-center gap-1 truncate font-medium text-foreground/80">
            {risky && <span className="size-1.5 shrink-0 rounded-full bg-danger" />}
            <span className="truncate">{occupant.name}</span>
          </span>
        </Link>
      </Tooltip>
    );
  }

  const body = (
    <>
      {head}
      <span className="flex items-center gap-1 truncate opacity-80">
        {bed.status === 'maintenance' && <Wrench className="size-3" />}
        {bed.status === 'cleaning' && <Sparkles className="size-3" />}
        {style.label}
      </span>
    </>
  );

  if (!can.clinical) return <div className={base}>{body}</div>;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={cn(base, 'cursor-pointer', update.isPending && 'animate-pulse')} aria-label={`Bed ${bed.label}: ${style.label}. Change status`}>
          {body}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Bed {bed.label}</DropdownMenuLabel>
        {(['available', 'cleaning', 'maintenance'] as BedStatus[])
          .filter((s) => s !== bed.status)
          .map((s) => (
            <DropdownMenuItem key={s} onSelect={() => update.mutate(s)}>
              <span className={cn('size-2.5 rounded-sm', STATUS_STYLE[s].bar)} />
              {s === 'available' ? 'Mark available' : s === 'cleaning' ? 'Send for cleaning' : 'Mark under maintenance'}
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
