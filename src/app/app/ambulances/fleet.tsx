'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ambulance as AmbulanceIcon, Clock, MapPin, MoreHorizontal, Navigation, Pencil, Plus, Trash2, User, Users } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import { cn, timeAgo } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { FleetMap } from './_components/fleet-map';
import { RemoveVehicleDialog, VehicleDialog } from './_components/vehicle-dialogs';
import { IDLE_STATUSES, STATUSES, STATUS_META, statusOf, vehicleTypeShort, type Ambulance, type AmbulanceStatus } from './_components/shared';

const STATUS_RANK: Record<AmbulanceStatus, number> = { en_route: 0, dispatched: 1, at_hospital: 2, available: 3, offline: 4 };

export function Fleet() {
  const { orgId, can } = useOrg();
  const fleet = useQuery({
    queryKey: ['ambulances', orgId],
    enabled: !!orgId,
    queryFn: async () => unwrap(await getSupabase().from('ambulances').select('*').eq('organization_id', orgId!).order('call_sign')),
  });
  useLiveRefresh(['ambulances'], [['ambulances']], 800);

  const [selected, setSelected] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<AmbulanceStatus | ''>('');
  const [editing, setEditing] = useState<Ambulance | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Ambulance | null>(null);

  const vehicles = useMemo(() => fleet.data ?? [], [fleet.data]);
  const counts = useMemo(() => {
    const c = Object.fromEntries(STATUSES.map((s) => [s.value, 0])) as Record<AmbulanceStatus, number>;
    for (const v of vehicles) c[statusOf(v)]++;
    return c;
  }, [vehicles]);
  const list = useMemo(
    () =>
      vehicles
        .filter((v) => !statusFilter || statusOf(v) === statusFilter)
        .sort((a, b) => STATUS_RANK[statusOf(a)] - STATUS_RANK[statusOf(b)] || a.call_sign.localeCompare(b.call_sign, undefined, { numeric: true })),
    [vehicles, statusFilter],
  );
  const unlocated = vehicles.filter((v) => v.lat == null || v.lng == null).length;

  // Bring the card of a vehicle picked on the map into view.
  useEffect(() => {
    if (selected) document.getElementById(`vehicle-${selected}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selected]);

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Ambulances"
        description="Fleet status, inbound patients and live positions."
        actions={
          can.manageFacility && (
            <Button onClick={() => setAdding(true)}>
              <Plus /> Add vehicle
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {STATUSES.map((s) => {
          const active = statusFilter === s.value;
          return (
            <button
              key={s.value}
              type="button"
              onClick={() => setStatusFilter(active ? '' : s.value)}
              aria-pressed={active}
              className={cn(
                'rounded-xl border border-border bg-card p-4 text-left shadow-xs transition hover:border-ring/50',
                active && 'border-primary ring-2 ring-primary/20',
              )}
            >
              <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span className={cn('size-2 rounded-full', s.dot)} />
                {s.value === 'en_route' ? 'En route' : s.label}
              </span>
              {fleet.isLoading ? <Skeleton className="mt-2 h-7 w-10" /> : <span className="mt-1 block text-2xl font-semibold tracking-tight tabular">{counts[s.value]}</span>}
            </button>
          );
        })}
      </div>

      {fleet.error && <ErrorState error={fleet.error} className="mt-4" />}

      <Card className="mt-6">
        <CardHeader>
          <div>
            <CardTitle>Fleet map</CardTitle>
            <CardDescription>
              Positions relative to the hospital{unlocated ? ` · ${unlocated} vehicle${unlocated === 1 ? '' : 's'} without GPS` : ''}. Select a marker to find its card.
            </CardDescription>
          </div>
          <div className="hidden flex-wrap justify-end gap-x-3 gap-y-1 text-[11px] text-muted-foreground md:flex">
            {STATUSES.map((s) => (
              <span key={s.value} className="inline-flex items-center gap-1">
                <span className={cn('size-2 rounded-full', s.dot)} /> {s.value === 'en_route' ? 'En route' : s.label}
              </span>
            ))}
          </div>
        </CardHeader>
        <CardContent>{fleet.isLoading ? <Skeleton className="aspect-[800/380] w-full" /> : <FleetMap vehicles={vehicles} selected={selected} onSelect={setSelected} />}</CardContent>
      </Card>

      <div className="mb-3 mt-6 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">
          Vehicles <span className="font-normal text-muted-foreground">({list.length})</span>
        </h2>
        <Select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as AmbulanceStatus | '')} className="w-48">
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </div>

      {fleet.isLoading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : !vehicles.length ? (
        <EmptyState
          icon={AmbulanceIcon}
          title="No vehicles in your fleet"
          description={can.manageFacility ? 'Add ambulances to track their status, crew and inbound patients.' : 'An administrator can add vehicles to the fleet.'}
          action={
            can.manageFacility && (
              <Button size="sm" onClick={() => setAdding(true)}>
                <Plus /> Add vehicle
              </Button>
            )
          }
        />
      ) : !list.length ? (
        <EmptyState
          icon={AmbulanceIcon}
          title={`No vehicles ${STATUS_META[statusFilter as AmbulanceStatus]?.label.toLowerCase() ?? 'match'}`}
          action={
            <Button size="sm" variant="outline" onClick={() => setStatusFilter('')}>
              Show all vehicles
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((v) => (
            <VehicleCard
              key={v.id}
              vehicle={v}
              selected={selected === v.id}
              onSelect={() => setSelected(selected === v.id ? null : v.id)}
              onEdit={() => setEditing(v)}
              onRemove={() => setRemoving(v)}
            />
          ))}
        </div>
      )}

      {can.isStaff && <VehicleDialog open={adding || !!editing} vehicle={editing ?? undefined} onClose={() => {
            setAdding(false);
            setEditing(null);
          }} />}
      {can.manageFacility && <RemoveVehicleDialog vehicle={removing} onClose={() => setRemoving(null)} />}
    </div>
  );
}

function VehicleCard({
  vehicle: v,
  selected,
  onSelect,
  onEdit,
  onRemove,
}: {
  vehicle: Ambulance;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { can } = useOrg();
  const status = statusOf(v);
  const meta = STATUS_META[status];
  const hasJob = !IDLE_STATUSES.includes(status) && (v.patient_name || v.destination || v.eta_minutes != null);

  const setStatus = useAction(
    async (next: AmbulanceStatus) =>
      unwrap(
        await getSupabase()
          .from('ambulances')
          .update(IDLE_STATUSES.includes(next) ? { status: next, patient_name: null, destination: null, eta_minutes: null } : { status: next })
          .eq('id', v.id),
      ),
    { success: `${v.call_sign} status updated`, invalidate: [['ambulances']] },
  );

  return (
    <Card id={`vehicle-${v.id}`} className={cn('scroll-mt-24 p-4 transition', selected && 'border-primary ring-2 ring-primary/20')}>
      <div className="flex items-start justify-between gap-3">
        <button type="button" onClick={onSelect} className="flex min-w-0 items-center gap-3 text-left" aria-pressed={selected} aria-label={`Show ${v.call_sign} on the map`}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg" style={{ background: `color-mix(in oklch, ${meta.color} 14%, transparent)`, color: meta.color }}>
            <AmbulanceIcon className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-mono text-sm font-semibold">{v.call_sign}</span>
            <span className="mt-0.5 flex items-center gap-1.5">
              <Badge>{vehicleTypeShort(v.vehicle_type)}</Badge>
              <span className="inline-flex items-center gap-1 text-xs" style={{ color: meta.color }}>
                <span className={cn('size-1.5 rounded-full', meta.dot, status === 'en_route' && 'animate-pulse')} />
                {meta.label}
              </span>
            </span>
          </span>
        </button>
        {(can.isStaff || can.manageFacility) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Manage ${v.call_sign}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil /> Edit details
              </DropdownMenuItem>
              {can.manageFacility && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={onRemove} className="text-danger [&_svg]:text-danger">
                    <Trash2 /> Remove vehicle
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <dl className="mt-4 grid gap-2 text-xs">
        <Detail icon={Users} label="Crew" value={v.crew} />
        {hasJob ? (
          <>
            <Detail icon={User} label="Patient" value={v.patient_name} />
            <Detail icon={MapPin} label="Destination" value={v.destination} />
            <Detail
              icon={Navigation}
              label="ETA"
              value={v.eta_minutes != null ? <span className={cn('font-semibold', status === 'en_route' && v.eta_minutes <= 5 && 'text-danger')}>{v.eta_minutes} min</span> : null}
            />
          </>
        ) : (
          <p className="text-muted-foreground">{status === 'offline' ? 'Out of service.' : 'No active job.'}</p>
        )}
      </dl>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
          <Clock className="size-3" /> Updated {timeAgo(v.updated_at)}
        </span>
        {can.isStaff && (
          <Select
            aria-label={`Status of ${v.call_sign}`}
            value={status}
            disabled={setStatus.isPending}
            onChange={(e) => setStatus.mutate(e.target.value as AmbulanceStatus)}
            className="h-8 w-44 text-xs"
          >
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        )}
      </div>
    </Card>
  );
}

function Detail({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <dt className="w-20 shrink-0 text-muted-foreground">{label}</dt>
      <dd className={cn('min-w-0 flex-1 truncate', !value && 'text-muted-foreground')}>{value || '—'}</dd>
    </div>
  );
}
