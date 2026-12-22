'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { HeartPulse, Plus, TrendingDown, TrendingUp } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import type { Enum } from '@/lib/types';
import { cn, fmtDateTime, titleCase } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Skeleton, Switch } from '@/components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { EmptyState } from '@/components/app/empty-state';
import type { PatientRecord } from '../use-patient';
import { VITALS, chartTooltip, outOfRange, type VitalKey } from './vitals-shared';

const RANGES = [
  { value: 6, label: '6 h' },
  { value: 24, label: '24 h' },
  { value: 24 * 7, label: '7 d' },
  { value: 24 * 30, label: '30 d' },
];

export function VitalsTab({ record }: { record: PatientRecord }) {
  const { can } = useOrg();
  const pid = record.patient!.id;
  const [hours, setHours] = useState(24);
  const [metric, setMetric] = useState<VitalKey>('heart_rate');
  const [recording, setRecording] = useState(false);

  const vitals = useQuery({
    queryKey: ['patient', pid, 'vitals', hours],
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('vitals')
          .select('*')
          .eq('patient_id', pid)
          .gte('recorded_at', new Date(Date.now() - hours * 3600_000).toISOString())
          .order('recorded_at', { ascending: true })
          .limit(1000),
      ),
  });

  const trend = useQuery({
    queryKey: ['patient', pid, 'trend', record.active?.id],
    enabled: !!record.active,
    queryFn: async () => unwrap(await getSupabase().rpc('vitals_trend', { p_admission: record.active!.id, p_window: 10 })),
  });

  const def = VITALS.find((v) => v.key === metric)!;
  const series = useMemo(
    () =>
      (vitals.data ?? [])
        .filter((v) => v[metric] != null)
        .map((v) => ({
          t: format(new Date(v.recorded_at), hours > 48 ? 'dd MMM HH:mm' : 'HH:mm'),
          value: Number(v[metric]),
          dia: metric === 'systolic_bp' ? v.diastolic_bp : undefined,
        })),
    [vitals.data, metric, hours],
  );

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle>Vital signs</CardTitle>
            <CardDescription>Shaded band is the NEWS2 zero-score range</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={metric} onChange={(e) => setMetric(e.target.value as VitalKey)} className="h-8 w-44 text-xs" aria-label="Vital sign">
              {VITALS.map((v) => (
                <option key={v.key} value={v.key}>{v.label}</option>
              ))}
            </Select>
            <div className="flex rounded-lg border border-border bg-muted p-0.5">
              {RANGES.map((r) => (
                <button
                  key={r.value}
                  onClick={() => setHours(r.value)}
                  className={cn('rounded-md px-2.5 py-1 text-xs font-medium', hours === r.value ? 'bg-card shadow-sm' : 'text-muted-foreground hover:text-foreground')}
                >
                  {r.label}
                </button>
              ))}
            </div>
            {can.recordVitals && record.active && (
              <Button size="sm" onClick={() => setRecording(true)}>
                <Plus /> Record vitals
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="h-72">
          {vitals.isLoading ? (
            <Skeleton className="h-full" />
          ) : series.length === 0 ? (
            <EmptyState icon={HeartPulse} title="No readings in this period" className="h-full" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series} margin={{ left: -16, right: 8, top: 8 }}>
                <ReferenceArea y1={def.normal[0]} y2={def.normal[1]} fill="var(--success)" fillOpacity={0.07} />
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="t" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={chartTooltip} formatter={(v) => [`${v} ${def.unit}`, def.label]} />
                <Line type="monotone" dataKey="value" stroke={def.color} strokeWidth={2} dot={series.length < 40} />
                {metric === 'systolic_bp' && <Line type="monotone" dataKey="dia" name="Diastolic" stroke={def.color} strokeOpacity={0.45} strokeDasharray="4 3" strokeWidth={1.5} dot={false} />}
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {record.active && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Trend analysis</CardTitle>
              <CardDescription>Least-squares slope over the last 10 readings (the same model that raises trend alerts)</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {!trend.data ? (
              <Skeleton className="h-16" />
            ) : (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {trend.data.map((t) => {
                  const v = VITALS.find((x) => x.key === t.vital);
                  const slope = Number(t.slope ?? 0);
                  const fit = Number(t.r2 ?? 0);
                  const worsening =
                    fit >= 0.4 &&
                    ((t.vital === 'heart_rate' && slope >= 3) ||
                      (t.vital === 'systolic_bp' && slope <= -3) ||
                      (t.vital === 'spo2' && slope <= -0.5) ||
                      (t.vital === 'temperature' && slope >= 0.15) ||
                      (t.vital === 'respiratory_rate' && slope >= 1.5));
                  return (
                    <div key={t.vital} className={cn('rounded-lg border p-3', worsening ? 'border-danger/30 bg-danger-soft/50' : 'border-border')}>
                      <p className="text-[11px] font-medium text-muted-foreground">{v?.label ?? titleCase(t.vital)}</p>
                      <p className={cn('mt-1 flex items-center gap-1 text-lg font-semibold tabular', worsening && 'text-danger')}>
                        {slope >= 0 ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}
                        {slope > 0 ? '+' : ''}
                        {slope.toFixed(2)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">per reading · R² {fit.toFixed(2)} · n={t.n}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Readings</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Time</TH>
                <TH>HR</TH>
                <TH>BP</TH>
                <TH>SpO₂</TH>
                <TH>Temp</TH>
                <TH>RR</TH>
                <TH className="hidden md:table-cell">ACVPU</TH>
                <TH className="hidden md:table-cell">Source</TH>
              </TR>
            </THead>
            <TBody>
              {[...(vitals.data ?? [])].reverse().slice(0, 50).map((v) => (
                <TR key={v.id}>
                  <TD className="whitespace-nowrap text-muted-foreground">{fmtDateTime(v.recorded_at)}</TD>
                  <Cell k="heart_rate" v={v.heart_rate} />
                  <TD className={cn('tabular', outOfRange('systolic_bp', v.systolic_bp) && 'font-medium text-danger')}>
                    {v.systolic_bp ?? '—'}{v.diastolic_bp ? `/${v.diastolic_bp}` : ''}
                  </TD>
                  <Cell k="spo2" v={v.spo2} suffix={v.on_oxygen ? ' O₂' : ''} />
                  <Cell k="temperature" v={v.temperature} />
                  <Cell k="respiratory_rate" v={v.respiratory_rate} />
                  <TD className={cn('hidden md:table-cell', v.consciousness !== 'alert' && 'font-medium text-danger')}>{titleCase(v.consciousness)}</TD>
                  <TD className="hidden text-muted-foreground md:table-cell">{titleCase(v.source)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
          {!vitals.data?.length && <p className="px-5 py-6 text-center text-sm text-muted-foreground">No readings in this period.</p>}
        </CardContent>
      </Card>

      {record.active && <RecordVitalsDialog open={recording} onOpenChange={setRecording} admissionId={record.active.id} orgId={record.patient!.organization_id} patientId={pid} />}
    </div>
  );
}

function Cell({ k, v, suffix = '' }: { k: VitalKey; v: number | null; suffix?: string }) {
  return <TD className={cn('tabular', outOfRange(k, v) && 'font-medium text-danger')}>{v ?? '—'}{v != null ? suffix : ''}</TD>;
}

function num(form: FormData, key: string) {
  const s = String(form.get(key) ?? '').trim();
  return s === '' ? null : Number(s);
}

function RecordVitalsDialog({
  open,
  onOpenChange,
  admissionId,
  orgId,
  patientId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  admissionId: string;
  orgId: string;
  patientId: string;
}) {
  const [oxygen, setOxygen] = useState(false);
  const save = useAction(
    async (form: FormData) =>
      unwrap(
        await getSupabase()
          .from('vitals')
          .insert({
            admission_id: admissionId,
            organization_id: orgId,
            patient_id: patientId,
            heart_rate: num(form, 'heart_rate'),
            systolic_bp: num(form, 'systolic_bp'),
            diastolic_bp: num(form, 'diastolic_bp'),
            spo2: num(form, 'spo2'),
            temperature: num(form, 'temperature'),
            respiratory_rate: num(form, 'respiratory_rate'),
            blood_glucose: num(form, 'blood_glucose'),
            consciousness: String(form.get('consciousness')) as Enum<'consciousness'>,
            on_oxygen: oxygen,
            notes: String(form.get('notes') ?? '').trim() || null,
            source: 'manual',
          })
          .select('id')
          .single(),
      ),
    {
      success: 'Observations recorded. NEWS2 updated.',
      invalidate: [['patient'], ['admissions'], ['dashboard'], ['alerts']],
      onSuccess: () => {
        onOpenChange(false);
        setOxygen(false);
      },
    },
  );

  const fields: { name: string; label: string; unit: string; min: number; max: number; step?: string }[] = [
    { name: 'heart_rate', label: 'Heart rate', unit: 'bpm', min: 0, max: 300 },
    { name: 'respiratory_rate', label: 'Resp. rate', unit: '/min', min: 0, max: 80 },
    { name: 'systolic_bp', label: 'Systolic BP', unit: 'mmHg', min: 0, max: 300 },
    { name: 'diastolic_bp', label: 'Diastolic BP', unit: 'mmHg', min: 0, max: 250 },
    { name: 'spo2', label: 'SpO₂', unit: '%', min: 0, max: 100, step: '0.1' },
    { name: 'temperature', label: 'Temperature', unit: '°C', min: 25, max: 45, step: '0.1' },
    { name: 'blood_glucose', label: 'Blood glucose', unit: 'mg/dL', min: 0, max: 1000, step: '0.1' },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Record observations" description="NEWS2 is calculated automatically and alerts fire if thresholds are crossed." size="lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(new FormData(e.currentTarget));
          }}
        >
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {fields.map((f) => (
              <Field key={f.name} label={`${f.label} (${f.unit})`} htmlFor={f.name}>
                <Input id={f.name} name={f.name} type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step ?? '1'} required={f.name !== 'blood_glucose' && f.name !== 'diastolic_bp'} />
              </Field>
            ))}
            <Field label="Consciousness (ACVPU)" htmlFor="consciousness">
              <Select id="consciousness" name="consciousness" defaultValue="alert">
                <option value="alert">Alert</option>
                <option value="new_confusion">New confusion</option>
                <option value="voice">Responds to voice</option>
                <option value="pain">Responds to pain</option>
                <option value="unresponsive">Unresponsive</option>
              </Select>
            </Field>
          </div>
          <label className="mt-4 flex items-center gap-3 rounded-lg border border-border p-3 text-sm">
            <Switch checked={oxygen} onCheckedChange={setOxygen} />
            Patient is on supplemental oxygen
          </label>
          <Field label="Notes" htmlFor="notes" className="mt-4">
            <Textarea id="notes" name="notes" rows={2} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>Save observations</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
