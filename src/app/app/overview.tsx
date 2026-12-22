'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity, AlertTriangle, ArrowRight, BedDouble, CalendarDays, Clock, FlaskConical, HeartPulse, IndianRupee, Timer, UsersRound,
} from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { format } from 'date-fns';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useActiveAdmissions, useDashboardStats, unwrap } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import { cn, fmtMoney, timeAgo } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { EwsScore, SeverityBadge } from '@/components/app/clinical-badges';
import { AlertActions } from '@/components/app/alert-actions';

const EWS_COLORS: Record<string, string> = {
  low: 'var(--success)',
  medium: 'var(--warning)',
  high: 'var(--danger)',
  urgent: 'color-mix(in oklch, var(--danger) 70%, black)',
  none: 'var(--muted-foreground)',
};

export function Overview() {
  const { profile, org, orgId } = useOrg();
  const stats = useDashboardStats();
  const admissions = useActiveAdmissions();
  useLiveRefresh(['vitals', 'alerts', 'admissions'], [['dashboard'], ['admissions'], ['alerts']], 2500);

  const s = stats.data;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const currency = 'INR';

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={org?.name}
        title={`${greeting}${firstName(profile?.full_name) ? `, ${firstName(profile?.full_name)}` : ''}`}
        description="Here is what is happening across your hospital right now."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/app/monitor">
                <Activity /> Live monitor
              </Link>
            </Button>
            <Button asChild>
              <Link href="/app/admissions?admit=1">
                <BedDouble /> Admit patient
              </Link>
            </Button>
          </>
        }
      />

      {stats.error && <ErrorState error={stats.error} className="mb-6" />}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard loading={!s} label="Inpatients" value={s?.active_admissions} icon={UsersRound} hint={s ? `${s.total_patients} registered` : undefined} />
        <StatCard
          loading={!s}
          label="Bed occupancy"
          value={s ? `${s.beds_total ? Math.round((s.beds_occupied / s.beds_total) * 100) : 0}%` : undefined}
          icon={BedDouble}
          tone="info"
          hint={s ? `${s.beds_occupied} of ${s.beds_total} beds` : undefined}
        />
        <StatCard loading={!s} label="ICU" value={s ? `${s.icu_occupied}/${s.icu_total}` : undefined} icon={HeartPulse} tone="warning" hint="critical-care beds in use" />
        <StatCard
          loading={!s}
          label="Open alerts"
          value={s?.alerts_open}
          icon={AlertTriangle}
          tone="danger"
          hint={s ? <span className={cn(s.alerts_critical > 0 && 'font-medium text-danger')}>{s.alerts_critical} critical</span> : undefined}
        />
        <StatCard loading={!s} label="High NEWS2" value={s?.high_risk_patients} icon={Activity} tone="danger" hint="score ≥ high threshold" />
        <StatCard loading={!s} label="Pending labs" value={s?.labs_pending} icon={FlaskConical} tone="success" hint={s ? `${s.appointments_today} appointments today` : undefined} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Patients needing attention</CardTitle>
              <CardDescription>Inpatients ranked by their latest NEWS2 score</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/app/admissions">
                Full census <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="px-2 pb-2">
            {admissions.isLoading ? (
              <div className="grid gap-2 px-3 pb-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
            ) : !admissions.data?.length ? (
              <EmptyState
                className="m-3"
                icon={BedDouble}
                title="No inpatients yet"
                description="Admit a patient to start monitoring, or load the demo hospital from Settings."
                action={<Button size="sm" asChild><Link href="/app/admissions?admit=1">Admit patient</Link></Button>}
              />
            ) : (
              <ul className="divide-y divide-border">
                {admissions.data.slice(0, 8).map((a) => (
                  <li key={a.id}>
                    <Link href={`/app/patients/${a.patient_id}`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition hover:bg-muted/60">
                      <EwsScore score={a.latest_ews_score} category={a.latest_ews_category} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{a.patient?.full_name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {a.ward?.name ?? 'Unassigned'}
                          {a.bed ? ` · ${a.bed.label}` : ''} · {a.diagnosis ?? a.reason ?? 'No working diagnosis'}
                        </p>
                      </div>
                      <div className="hidden text-right sm:block">
                        <p className="text-xs text-muted-foreground">Last obs</p>
                        <p className={cn('text-xs font-medium tabular', isStale(a.last_vitals_at) && 'text-warning')}>{a.last_vitals_at ? timeAgo(a.last_vitals_at) : 'none'}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <LiveAlerts orgId={orgId} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Admissions & discharges</CardTitle>
              <CardDescription>Last 14 days</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            {!s ? (
              <Skeleton className="h-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={s.admissions_trend.map((d) => ({ ...d, label: format(new Date(d.day), 'dd MMM') }))} margin={{ left: -20, right: 8, top: 8 }}>
                  <defs>
                    <linearGradient id="gAdm" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gDis" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} interval={1} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="admitted" name="Admitted" stroke="var(--chart-1)" strokeWidth={2} fill="url(#gAdm)" />
                  <Area type="monotone" dataKey="discharged" name="Discharged" stroke="var(--chart-2)" strokeWidth={2} fill="url(#gDis)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Risk mix</CardTitle>
              <CardDescription>Inpatients by NEWS2 band</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            {!s ? (
              <Skeleton className="h-full" />
            ) : (
              <EwsDonut distribution={s.ews_distribution} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Ward occupancy</CardTitle>
              <CardDescription>Occupied vs total beds</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/app/beds">
                Bed board <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="h-60">
            {!s ? (
              <Skeleton className="h-full" />
            ) : s.ward_occupancy.length === 0 ? (
              <EmptyState icon={BedDouble} title="No wards configured" description="Add wards and beds under Beds & wards." className="h-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.ward_occupancy} margin={{ left: -20, right: 8, top: 8 }} barGap={-18}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="ward" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--muted)' }} />
                  <Bar dataKey="total" name="Beds" fill="var(--muted)" radius={[6, 6, 0, 0]} barSize={18} />
                  <Bar dataKey="occupied" name="Occupied" fill="var(--chart-1)" radius={[6, 6, 0, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <StatCard loading={!s} label="Revenue (30 d)" value={s ? fmtMoney(s.revenue_30d, currency) : undefined} icon={IndianRupee} tone="success" />
          <StatCard loading={!s} label="Outstanding" value={s ? fmtMoney(s.outstanding, currency) : undefined} icon={IndianRupee} tone="warning" />
          <StatCard loading={!s} label="Avg stay" value={s?.avg_length_of_stay_days != null ? `${s.avg_length_of_stay_days} d` : '—'} icon={CalendarDays} tone="info" hint="last 90 days" />
          <StatCard loading={!s} label="Time to acknowledge" value={s?.mean_ack_minutes != null ? `${s.mean_ack_minutes} m` : '—'} icon={Timer} hint="mean, last 7 days" />
        </div>
      </div>
    </div>
  );
}

const tooltipStyle = {
  background: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  fontSize: 12,
  color: 'var(--foreground)',
};

function firstName(name?: string | null) {
  const parts = (name ?? '').split(/\s+/).filter((p) => p && !/^(dr|prof|mr|mrs|ms)\.?$/i.test(p));
  return parts[0] ?? '';
}

function isStale(ts: string | null) {
  return !ts || Date.now() - new Date(ts).getTime() > 4 * 3600_000;
}

function EwsDonut({ distribution }: { distribution: Record<string, number> }) {
  const order = ['low', 'medium', 'high', 'urgent', 'none'];
  const data = order.filter((k) => distribution[k]).map((k) => ({ name: k, value: distribution[k] }));
  const total = data.reduce((a, b) => a + b.value, 0);
  if (!total) return <EmptyState icon={Activity} title="No observations yet" className="h-full" />;
  return (
    <div className="flex h-full items-center gap-4">
      <div className="relative h-full flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="90%" paddingAngle={2} strokeWidth={0}>
              {data.map((d) => (
                <Cell key={d.name} fill={EWS_COLORS[d.name]} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular">{total}</span>
          <span className="text-[11px] text-muted-foreground">inpatients</span>
        </div>
      </div>
      <ul className="grid gap-2 text-xs">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 rounded-sm" style={{ background: EWS_COLORS[d.name] }} />
            <span className="w-14 capitalize text-muted-foreground">{d.name === 'none' ? 'No obs' : d.name}</span>
            <span className="font-medium tabular">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LiveAlerts({ orgId }: { orgId: string | null }) {
  const { data, isLoading } = useQuery({
    queryKey: ['alerts', 'feed', orgId],
    enabled: !!orgId,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('alerts')
          .select('*, patient:patients(id, full_name)')
          .eq('organization_id', orgId!)
          .in('status', ['active', 'escalated', 'acknowledged'])
          .order('triggered_at', { ascending: false })
          .limit(8),
      ),
  });

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-danger" />
            </span>
            Live alerts
          </CardTitle>
          <CardDescription>Updates in real time</CardDescription>
        </div>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/app/alerts">
            All <ArrowRight />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="flex-1">
        {isLoading ? (
          <div className="grid gap-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : !data?.length ? (
          <EmptyState icon={AlertTriangle} title="No open alerts" description="Early-warning and threshold alerts appear here the moment they fire." />
        ) : (
          <ul className="grid gap-2">
            {data.map((a) => (
              <li key={a.id} className={cn('rounded-lg border p-3', a.status === 'acknowledged' ? 'border-border' : 'border-danger/30 bg-danger-soft/40')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/app/patients/${a.patient_id}`} className="block truncate text-sm font-medium hover:underline">
                      {a.patient?.full_name ?? 'Patient'}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">{a.title}</p>
                  </div>
                  <SeverityBadge severity={a.severity} />
                </div>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Clock className="size-3" /> {timeAgo(a.triggered_at)}
                </p>
                <div className="mt-2">
                  <AlertActions alert={a} compact />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
