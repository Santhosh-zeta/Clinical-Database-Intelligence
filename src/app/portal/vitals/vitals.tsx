'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { HeartPulse } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getSupabase } from '@/lib/supabase/client';
import { unwrap } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import type { Patient } from '@/lib/types';
import { fmtDateTime, titleCase } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { CareTeamNote, PatientGate } from '../_components/patient';

type MetricKey = 'heart_rate' | 'blood_pressure' | 'spo2' | 'temperature' | 'respiratory_rate';

// Typical adult resting ranges, shown as a soft band for orientation only.
const METRICS: Record<MetricKey, { label: string; unit: string; about: string; band?: [number, number]; domain: [number | 'auto', number | 'auto'] }> = {
  heart_rate: { label: 'Heart rate', unit: 'beats per minute', about: 'How many times your heart beats each minute.', band: [60, 100], domain: ['auto', 'auto'] },
  blood_pressure: {
    label: 'Blood pressure',
    unit: 'mmHg',
    about: 'The top number (systolic) is the pressure when your heart beats; the bottom (diastolic) is between beats.',
    domain: ['auto', 'auto'],
  },
  spo2: { label: 'Oxygen level', unit: '%', about: 'How much oxygen your blood is carrying (SpO₂).', band: [95, 100], domain: [80, 100] },
  temperature: { label: 'Temperature', unit: '°C', about: 'Your body temperature.', band: [36.1, 37.8], domain: [34, 41] },
  respiratory_rate: { label: 'Breathing rate', unit: 'breaths per minute', about: 'How many breaths you take each minute.', band: [12, 20], domain: ['auto', 'auto'] },
};

export function PortalVitals() {
  return <PatientGate>{(patient) => <Vitals patient={patient} />}</PatientGate>;
}

function Vitals({ patient }: { patient: Patient }) {
  const [metric, setMetric] = useState<MetricKey>('heart_rate');
  useLiveRefresh(['vitals'], [['portal', 'vitals']]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['portal', 'vitals', patient.id],
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('vitals')
          .select('id, recorded_at, heart_rate, systolic_bp, diastolic_bp, spo2, temperature, respiratory_rate, on_oxygen, consciousness')
          .eq('patient_id', patient.id)
          .order('recorded_at', { ascending: false })
          .limit(200),
      ),
  });

  const chart = [...(data ?? [])].reverse().map((v) => ({
    t: format(new Date(v.recorded_at), 'dd MMM HH:mm'),
    heart_rate: v.heart_rate,
    systolic: v.systolic_bp,
    diastolic: v.diastolic_bp,
    spo2: v.spo2 != null ? Number(v.spo2) : null,
    temperature: v.temperature != null ? Number(v.temperature) : null,
    respiratory_rate: v.respiratory_rate,
  }));
  const m = METRICS[metric];

  return (
    <div className="animate-fade-in">
      <PageHeader title="Your vital signs" description="Measurements your care team has recorded, most recent first." />

      {error && <ErrorState error={error} className="mb-6" />}

      <Card className="mb-6">
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle>{m.label}</CardTitle>
            <CardDescription>{m.about}</CardDescription>
          </div>
          <Tabs value={metric} onValueChange={(v) => setMetric(v as MetricKey)}>
            <TabsList>
              {(Object.keys(METRICS) as MetricKey[]).map((k) => (
                <TabsTrigger key={k} value={k}>
                  {METRICS[k].label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent className="h-72">
          {isLoading ? (
            <Skeleton className="h-full" />
          ) : chart.length === 0 ? (
            <EmptyState icon={HeartPulse} title="No measurements yet" description="Your readings will appear here once your care team records them." className="h-full" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ left: -16, right: 12, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                {m.band && <ReferenceArea y1={m.band[0]} y2={m.band[1]} fill="var(--success)" fillOpacity={0.08} ifOverflow="extendDomain" />}
                <XAxis dataKey="t" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} minTickGap={32} />
                <YAxis domain={m.domain} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                {metric === 'blood_pressure' ? (
                  <>
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="systolic" name="Systolic (top)" stroke="var(--chart-1)" strokeWidth={2} dot={false} connectNulls />
                    <Line type="monotone" dataKey="diastolic" name="Diastolic (bottom)" stroke="var(--chart-2)" strokeWidth={2} dot={false} connectNulls />
                  </>
                ) : (
                  <Line type="monotone" dataKey={metric} name={m.label} stroke="var(--chart-1)" strokeWidth={2} dot={chart.length < 30} connectNulls />
                )}
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
        <p className="px-5 pb-4 text-xs text-muted-foreground">
          {m.band ? 'The shaded band shows a typical adult range for orientation. ' : ''}Readings are shown for your information. What&apos;s right for you may differ, so your care team&apos;s advice comes first.
        </p>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>All readings</CardTitle>
            <CardDescription>{data ? `${data.length} measurement${data.length === 1 ? '' : 's'}${data.length === 200 ? ' (latest 200)' : ''}` : 'Loading…'}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {isLoading ? (
            <div className="grid gap-2 px-5 pb-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-9" />
              ))}
            </div>
          ) : !data?.length ? (
            <p className="px-5 pb-4 text-sm text-muted-foreground">No readings yet.</p>
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH className="pl-5">When</TH>
                  <TH>Heart rate</TH>
                  <TH>Blood pressure</TH>
                  <TH>Oxygen</TH>
                  <TH>Temperature</TH>
                  <TH>Breathing</TH>
                  <TH className="pr-5">Notes</TH>
                </tr>
              </THead>
              <TBody>
                {data.map((v) => (
                  <TR key={v.id}>
                    <TD className="whitespace-nowrap pl-5">{fmtDateTime(v.recorded_at)}</TD>
                    <TD className="tabular">{v.heart_rate ?? '—'}</TD>
                    <TD className="tabular">{v.systolic_bp != null ? `${v.systolic_bp}/${v.diastolic_bp ?? '–'}` : '—'}</TD>
                    <TD className="tabular">{v.spo2 != null ? `${Number(v.spo2)}%` : '—'}</TD>
                    <TD className="tabular">{v.temperature != null ? `${Number(v.temperature).toFixed(1)}°C` : '—'}</TD>
                    <TD className="tabular">{v.respiratory_rate ?? '—'}</TD>
                    <TD className="pr-5">
                      <div className="flex flex-wrap gap-1">
                        {v.on_oxygen && <Badge tone="info">On oxygen</Badge>}
                        {v.consciousness !== 'alert' && <Badge tone="warning">{titleCase(v.consciousness)}</Badge>}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <CareTeamNote className="mt-6" />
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
