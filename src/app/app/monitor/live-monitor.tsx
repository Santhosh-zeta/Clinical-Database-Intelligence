'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, AlertTriangle, BedDouble, Clock, MonitorDot, Radio } from 'lucide-react';
import { useOrg } from '@/lib/org-context';
import { useActiveAdmissions, useSettings, useWards } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import type { Row } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label, Select } from '@/components/ui/input';
import { Skeleton, Switch } from '@/components/ui/misc';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { MonitorTile } from './_components/monitor-tile';
import { useMonitorVitals } from './_components/use-monitor-vitals';

const HIGH_RISK = new Set(['high', 'urgent']);

export function LiveMonitor() {
  const { can } = useOrg();
  const admissions = useActiveAdmissions();
  const settings = useSettings();
  // unwrap() infers `null` for single-row queries, so restate the row type here.
  const limits = (settings.data as Row<'organization_settings'> | null | undefined) ?? undefined;
  const wards = useWards();
  const vitals = useMonitorVitals(admissions.data);
  useLiveRefresh(['vitals', 'alerts', 'admissions'], [['admissions'], ['vitals']], 2000);

  const [ward, setWard] = useState('');
  const [onlyHigh, setOnlyHigh] = useState(false);
  // Advance the clock whenever fresh readings land so sparkline windows end at the newest point.
  const now = Math.max(useNow(30_000), vitals.dataUpdatedAt);

  const tiles = useMemo(
    () =>
      (admissions.data ?? [])
        .filter((a) => (!ward || a.ward_id === ward) && (!onlyHigh || (a.latest_ews_category && HIGH_RISK.has(a.latest_ews_category))))
        .sort((a, b) => (b.latest_ews_score ?? -1) - (a.latest_ews_score ?? -1)),
    [admissions.data, ward, onlyHigh],
  );

  const all = admissions.data ?? [];
  const highCount = all.filter((a) => a.latest_ews_category && HIGH_RISK.has(a.latest_ews_category)).length;
  const staleCount = all.filter((a) => !a.last_vitals_at || now - new Date(a.last_vitals_at).getTime() > 4 * 3600_000).length;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Live monitor"
        description={
          <>
            Bedside observations for every inpatient, highest NEWS2 first. Values outside your hospital&apos;s limits turn red.
            {can.clinical && (
              <span className="mt-1 flex items-center gap-1.5 text-xs">
                <Radio className="size-3.5 text-success" />
                The <span className="font-medium text-foreground">Live feed</span> toggle in the top bar streams simulated readings for demos and training.
              </span>
            )}
          </>
        }
        actions={
          <>
            <Select aria-label="Filter by ward" value={ward} onChange={(e) => setWard(e.target.value)} className="w-44">
              <option value="">All wards</option>
              {wards.data?.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
            <div className="flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3">
              <Switch id="only-high" checked={onlyHigh} onCheckedChange={setOnlyHigh} />
              <Label htmlFor="only-high" className="cursor-pointer text-xs">
                Only high risk
              </Label>
            </div>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap gap-2 text-xs">
        <Chip icon={MonitorDot} label="Monitored" value={all.length} loading={admissions.isLoading} />
        <Chip icon={AlertTriangle} label="High risk" value={highCount} tone="danger" loading={admissions.isLoading} />
        <Chip icon={Clock} label="Obs overdue (4 h+)" value={staleCount} tone="warning" loading={admissions.isLoading} />
        {vitals.isFetching && !vitals.isLoading && (
          <span className="inline-flex items-center gap-1.5 px-2 text-muted-foreground">
            <span className="size-1.5 animate-pulse rounded-full bg-primary" /> Updating
          </span>
        )}
      </div>

      {(admissions.error || vitals.error) && <ErrorState error={admissions.error ?? vitals.error} className="mb-4" />}

      {admissions.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-xl" />
          ))}
        </div>
      ) : !all.length ? (
        <EmptyState
          icon={BedDouble}
          title="Nobody to monitor yet"
          description="Admit a patient and their observations will stream here as they are recorded."
          action={
            can.admit && (
              <Button size="sm" asChild>
                <Link href="/app/admissions?admit=1">Admit patient</Link>
              </Button>
            )
          }
        />
      ) : !tiles.length ? (
        <EmptyState
          icon={Activity}
          title={onlyHigh ? 'No high-risk patients' : 'No inpatients on this ward'}
          description={onlyHigh ? 'Nobody currently scores in the high or urgent NEWS2 bands.' : 'Pick another ward to see its patients.'}
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setWard('');
                setOnlyHigh(false);
              }}
            >
              Show everyone
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {tiles.map((a) => (
            <MonitorTile key={a.id} admission={a} series={vitals.data?.get(a.id)} limits={limits} now={now} />
          ))}
        </div>
      )}
    </div>
  );
}

function Chip({
  icon: Icon,
  label,
  value,
  tone,
  loading,
}: {
  icon: typeof Activity;
  label: string;
  value: number;
  tone?: 'danger' | 'warning';
  loading?: boolean;
}) {
  return (
    <Card className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 shadow-none">
      <Icon className={tone === 'danger' ? 'size-3.5 text-danger' : tone === 'warning' ? 'size-3.5 text-warning' : 'size-3.5 text-primary'} />
      <span className="text-muted-foreground">{label}</span>
      {loading ? <Skeleton className="h-3.5 w-5" /> : <span className="font-semibold tabular">{value}</span>}
    </Card>
  );
}

/** A clock that ticks every `intervalMs`, so relative times and sparkline windows stay current. */
function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
