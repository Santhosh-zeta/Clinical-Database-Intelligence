'use client';

import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlertTriangle, ArrowRight, HeartPulse, History, Pill } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getSupabase } from '@/lib/supabase/client';
import { unwrap } from '@/lib/queries';
import { cn, fmtDateTime, timeAgo } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState } from '@/components/app/empty-state';
import { SeverityBadge, StatusBadge } from '@/components/app/clinical-badges';
import { AlertActions } from '@/components/app/alert-actions';
import { useLatestVitals, type PatientRecord } from '../use-patient';
import { VITALS, chartTooltip, outOfRange } from './vitals-shared';

export function OverviewTab({ record, onTab }: { record: PatientRecord; onTab: (t: string) => void }) {
  const pid = record.patient!.id;
  const active = record.active;
  const latest = useLatestVitals(active?.id);

  const ews = useQuery({
    queryKey: ['patient', pid, 'ews', active?.id],
    enabled: !!active,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('ews_scores')
          .select('total_score, category, calculated_at, rr_score, spo2_score, oxygen_score, bp_score, hr_score, consciousness_score, temp_score')
          .eq('admission_id', active!.id)
          .gte('calculated_at', new Date(Date.now() - 24 * 3600_000).toISOString())
          .order('calculated_at'),
      ),
  });

  const alerts = useQuery({
    queryKey: ['patient', pid, 'alerts'],
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('alerts')
          .select('*')
          .eq('patient_id', pid)
          .in('status', ['active', 'escalated', 'acknowledged'])
          .order('triggered_at', { ascending: false })
          .limit(5),
      ),
  });

  const meds = useQuery({
    queryKey: ['patient', pid, 'meds', 'active'],
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('prescriptions')
          .select('id, dose, frequency, route, status, medication:medications(name)')
          .eq('patient_id', pid)
          .in('status', ['active', 'on_hold'])
          .order('created_at', { ascending: false }),
      ),
  });

  const events = useQuery({
    queryKey: ['patient', pid, 'events', 'recent'],
    queryFn: async () =>
      unwrap(await getSupabase().from('patient_events').select('*').eq('patient_id', pid).order('created_at', { ascending: false }).limit(6)),
  });

  const lastEws = ews.data?.[ews.data.length - 1];

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="grid gap-6 xl:col-span-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Latest observations</CardTitle>
              <CardDescription>
                {latest.data ? `Recorded ${timeAgo(latest.data.recorded_at)} · ${latest.data.source}` : active ? 'No observations yet for this stay' : 'Not currently admitted'}
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onTab('vitals')}>
              All vitals <ArrowRight />
            </Button>
          </CardHeader>
          <CardContent>
            {latest.isLoading ? (
              <Skeleton className="h-24" />
            ) : !latest.data ? (
              <EmptyState icon={HeartPulse} title="No vitals to show" description={active ? 'Record a set of observations from the Vitals tab.' : 'Vitals are recorded during an admission.'} />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {VITALS.map((v) => {
                  const raw = latest.data![v.key];
                  const bad = outOfRange(v.key, raw);
                  return (
                    <div key={v.key} className={cn('rounded-lg border p-3', bad ? 'border-danger/30 bg-danger-soft/50' : 'border-border')}>
                      <p className="text-[11px] font-medium text-muted-foreground">{v.label}</p>
                      <p className={cn('mt-1 text-xl font-semibold tabular', bad && 'text-danger')}>
                        {raw ?? '—'}
                        {v.key === 'systolic_bp' && latest.data!.diastolic_bp ? <span className="text-sm text-muted-foreground">/{latest.data!.diastolic_bp}</span> : null}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{v.unit}</p>
                    </div>
                  );
                })}
              </div>
            )}
            {lastEws && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 text-muted-foreground">NEWS2 breakdown:</span>
                {(
                  [
                    ['RR', lastEws.rr_score],
                    ['SpO₂', lastEws.spo2_score],
                    ['O₂', lastEws.oxygen_score],
                    ['BP', lastEws.bp_score],
                    ['HR', lastEws.hr_score],
                    ['ACVPU', lastEws.consciousness_score],
                    ['Temp', lastEws.temp_score],
                  ] as const
                ).map(([k, s]) => (
                  <span
                    key={k}
                    className={cn(
                      'rounded-md border px-1.5 py-0.5 tabular',
                      s === 0 ? 'border-border text-muted-foreground' : s >= 3 ? 'border-danger/30 bg-danger-soft text-danger' : 'border-warning/30 bg-warning-soft',
                    )}
                  >
                    {k} {s}
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>NEWS2 — last 24 hours</CardTitle>
              <CardDescription>Shaded bands mark the medium (5–6) and high (7+) response zones</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="h-56">
            {!active ? (
              <EmptyState icon={HeartPulse} title="Not currently admitted" className="h-full" />
            ) : ews.isLoading ? (
              <Skeleton className="h-full" />
            ) : !ews.data?.length ? (
              <EmptyState icon={HeartPulse} title="No scores yet" className="h-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={ews.data.map((d) => ({ t: format(new Date(d.calculated_at), 'HH:mm'), score: d.total_score }))} margin={{ left: -24, right: 8, top: 8 }}>
                  <ReferenceArea y1={5} y2={6.99} fill="var(--warning)" fillOpacity={0.08} />
                  <ReferenceArea y1={7} y2={20} fill="var(--danger)" fillOpacity={0.08} />
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="t" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis domain={[0, (max: number) => Math.max(10, max + 1)]} allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={chartTooltip} />
                  <Line type="stepAfter" dataKey="score" name="NEWS2" stroke="var(--chart-4)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid content-start gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><AlertTriangle className="size-4 text-danger" /> Open alerts</CardTitle>
          </CardHeader>
          <CardContent>
            {alerts.isLoading ? (
              <Skeleton className="h-20" />
            ) : !alerts.data?.length ? (
              <p className="text-sm text-muted-foreground">No open alerts.</p>
            ) : (
              <ul className="grid gap-2">
                {alerts.data.map((a) => (
                  <li key={a.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{a.title}</p>
                        <p className="line-clamp-2 text-xs text-muted-foreground">{a.message}</p>
                      </div>
                      <SeverityBadge severity={a.severity} />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">{timeAgo(a.triggered_at)} · <StatusBadge status={a.status} /></span>
                      <AlertActions alert={a} compact />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Pill className="size-4 text-primary" /> Current medications</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => onTab('medications')}>Manage</Button>
          </CardHeader>
          <CardContent>
            {!meds.data?.length ? (
              <p className="text-sm text-muted-foreground">No active prescriptions.</p>
            ) : (
              <ul className="grid gap-2 text-sm">
                {meds.data.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{m.medication?.name}</span>
                      <span className="text-xs text-muted-foreground">{m.dose} · {m.frequency} · {m.route}</span>
                    </span>
                    {m.status !== 'active' && <StatusBadge status={m.status} />}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><History className="size-4 text-muted-foreground" /> Recent activity</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => onTab('timeline')}>Timeline</Button>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3">
              {(events.data ?? []).map((e) => (
                <li key={e.id} className="flex gap-3 text-sm">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                  <span className="min-w-0">
                    <span className="block truncate">{e.title}</span>
                    <span className="text-xs text-muted-foreground">{fmtDateTime(e.created_at)}</span>
                  </span>
                </li>
              ))}
              {events.data?.length === 0 && <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
