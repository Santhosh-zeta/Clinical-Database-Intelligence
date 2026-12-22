'use client';

import Link from 'next/link';
import { ArrowUpRight, Clock } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { format } from 'date-fns';
import type { Row } from '@/lib/types';
import type { MonitorAdmission } from './types';
import { cn, timeAgo } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { EwsScore } from '@/components/app/clinical-badges';
import { WINDOW_MS, type MonitorReading, type MonitorSeries } from './use-monitor-vitals';

type Limits = Pick<Row<'organization_settings'>, 'hr_min' | 'hr_max' | 'sbp_min' | 'sbp_max' | 'spo2_min' | 'temp_min' | 'temp_max' | 'rr_min' | 'rr_max'>;

const outside = (v: number | null | undefined, min?: number, max?: number) =>
  v != null && ((min != null && v < min) || (max != null && v > max));

export function MonitorTile({ admission: a, series, limits, now }: { admission: MonitorAdmission; series?: MonitorSeries; limits?: Limits; now: number }) {
  const v = series?.latest ?? null;
  const urgent = a.latest_ews_category === 'urgent';
  const high = a.latest_ews_category === 'high';

  return (
    <Card
      className={cn(
        'flex flex-col overflow-hidden transition-shadow hover:shadow-md',
        urgent && 'border-danger/60 animate-pulse-ring',
        high && 'border-danger/35',
      )}
    >
      <div className="flex items-start justify-between gap-3 p-4 pb-3">
        <div className="min-w-0">
          <Link href={`/app/patients/${a.patient_id}`} className="block truncate text-sm font-semibold hover:underline">
            {a.patient?.full_name ?? 'Unknown patient'}
          </Link>
          <p className="truncate text-xs text-muted-foreground">
            {a.ward?.name ?? 'No ward'}
            {a.bed ? ` · ${a.bed.label}` : ''}
          </p>
        </div>
        <EwsScore score={a.latest_ews_score} category={a.latest_ews_category} size="lg" />
      </div>

      <dl className="grid grid-cols-5 gap-px border-y border-border bg-border">
        <Vital label="HR" unit="bpm" value={v?.heart_rate} alarm={outside(v?.heart_rate, limits?.hr_min, limits?.hr_max)} />
        <Vital
          label="BP"
          unit="mmHg"
          value={v?.systolic_bp != null ? `${v.systolic_bp}/${v.diastolic_bp ?? '–'}` : null}
          alarm={outside(v?.systolic_bp, limits?.sbp_min, limits?.sbp_max)}
        />
        <Vital label="SpO₂" unit="%" value={v?.spo2 != null ? Math.round(Number(v.spo2)) : null} alarm={outside(v?.spo2 != null ? Number(v.spo2) : null, limits?.spo2_min)} />
        <Vital
          label="Temp"
          unit="°C"
          value={v?.temperature != null ? Number(v.temperature).toFixed(1) : null}
          alarm={outside(v?.temperature != null ? Number(v.temperature) : null, limits?.temp_min, limits?.temp_max)}
        />
        <Vital label="RR" unit="/min" value={v?.respiratory_rate} alarm={outside(v?.respiratory_rate, limits?.rr_min, limits?.rr_max)} />
      </dl>

      <div className="px-2 pt-2">
        <Sparkline points={series?.points ?? []} now={now} />
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 px-4 pb-3 pt-1 text-xs text-muted-foreground">
        <span className={cn('inline-flex items-center gap-1 tabular', isStale(a.last_vitals_at, now) && 'font-medium text-warning')}>
          <Clock className="size-3" />
          {a.last_vitals_at ? timeAgo(a.last_vitals_at) : 'No observations yet'}
        </span>
        <Link href={`/app/patients/${a.patient_id}`} className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline">
          Chart <ArrowUpRight className="size-3" />
        </Link>
      </div>
    </Card>
  );
}

function Vital({ label, unit, value, alarm }: { label: string; unit: string; value: number | string | null | undefined; alarm: boolean }) {
  return (
    <div className={cn('bg-card px-1.5 py-2 text-center', alarm && 'bg-danger-soft')}>
      <dt className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={cn('mt-0.5 text-base font-semibold leading-tight tabular', alarm ? 'text-danger' : value == null && 'text-muted-foreground')}>
        {value ?? '–'}
      </dd>
      <dd className="text-[10px] text-muted-foreground">{unit}</dd>
    </div>
  );
}

function Sparkline({ points, now }: { points: MonitorReading[]; now: number }) {
  const data = points.map((p) => ({
    t: new Date(p.recorded_at).getTime(),
    hr: p.heart_rate,
    spo2: p.spo2 != null ? Number(p.spo2) : null,
  }));

  if (data.length < 2) {
    return (
      <div className="flex h-14 items-center justify-center rounded-md border border-dashed border-border text-[11px] text-muted-foreground">
        {data.length ? 'One reading in the last 2 hours' : 'No readings in the last 2 hours'}
      </div>
    );
  }

  return (
    <div className="relative h-14">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
          <XAxis dataKey="t" type="number" scale="time" domain={[now - WINDOW_MS, now]} hide />
          <YAxis yAxisId="hr" hide domain={['dataMin - 5', 'dataMax + 5']} />
          <YAxis yAxisId="spo2" hide domain={[80, 100]} />
          <Tooltip
            cursor={{ stroke: 'var(--border)' }}
            contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11, color: 'var(--foreground)', padding: '4px 8px' }}
            labelFormatter={(t) => format(new Date(Number(t)), 'HH:mm')}
          />
          <Line yAxisId="hr" type="monotone" dataKey="hr" name="HR" stroke="var(--chart-4)" strokeWidth={1.6} dot={false} isAnimationActive={false} connectNulls />
          <Line yAxisId="spo2" type="monotone" dataKey="spo2" name="SpO₂" stroke="var(--chart-2)" strokeWidth={1.6} dot={false} isAnimationActive={false} connectNulls />
        </LineChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute right-1 top-0 flex gap-2 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="h-0.5 w-2.5 rounded bg-chart-4" /> HR
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-0.5 w-2.5 rounded bg-chart-2" /> SpO₂
        </span>
      </div>
    </div>
  );
}

function isStale(ts: string | null, now: number) {
  return !ts || now - new Date(ts).getTime() > 4 * 3600_000;
}
