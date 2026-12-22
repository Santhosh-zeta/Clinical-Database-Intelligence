'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity, AlertTriangle, ArrowRightLeft, CalendarDays, FileText, FlaskConical, History, LogIn, LogOut, MessageSquarePlus, Pill, Stethoscope, type LucideIcon,
} from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { cn, fmtDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState } from '@/components/app/empty-state';
import type { PatientRecord } from '../use-patient';

const ICONS: Record<string, { icon: LucideIcon; tone: string }> = {
  admission: { icon: LogIn, tone: 'bg-info-soft text-info' },
  discharge: { icon: LogOut, tone: 'bg-success-soft text-success' },
  transfer: { icon: ArrowRightLeft, tone: 'bg-info-soft text-info' },
  alert: { icon: AlertTriangle, tone: 'bg-danger-soft text-danger' },
  ews: { icon: Activity, tone: 'bg-warning-soft text-warning' },
  vitals: { icon: Activity, tone: 'bg-primary-soft text-primary' },
  prescription: { icon: Pill, tone: 'bg-primary-soft text-primary' },
  medication: { icon: Pill, tone: 'bg-muted text-muted-foreground' },
  diagnosis: { icon: FileText, tone: 'bg-warning-soft text-warning' },
  lab: { icon: FlaskConical, tone: 'bg-success-soft text-success' },
  consult: { icon: Stethoscope, tone: 'bg-info-soft text-info' },
  appointment: { icon: CalendarDays, tone: 'bg-muted text-muted-foreground' },
  note: { icon: MessageSquarePlus, tone: 'bg-muted text-foreground' },
};

const FILTERS = ['all', 'alert', 'prescription', 'lab', 'note'] as const;

export function TimelineTab({ record }: { record: PatientRecord }) {
  const { can } = useOrg();
  const patient = record.patient!;
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [note, setNote] = useState('');

  const events = useQuery({
    queryKey: ['patient', patient.id, 'events', filter],
    queryFn: async () => {
      let q = getSupabase()
        .from('patient_events')
        .select('*, author:profiles(full_name)')
        .eq('patient_id', patient.id)
        .order('created_at', { ascending: false })
        .limit(200);
      if (filter !== 'all') q = q.eq('event_type', filter);
      return unwrap(await q);
    },
  });

  const add = useAction(
    async () =>
      unwrap(
        await getSupabase()
          .from('patient_events')
          .insert({
            organization_id: patient.organization_id,
            patient_id: patient.id,
            admission_id: record.active?.id ?? null,
            event_type: 'note',
            title: 'Clinical note',
            description: note.trim(),
          })
          .select('id')
          .single(),
      ),
    { success: 'Note added', invalidate: [['patient', patient.id]], onSuccess: () => setNote('') },
  );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center">
          <CardTitle>Clinical timeline</CardTitle>
          <div className="flex flex-wrap gap-1">
            {FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={cn('rounded-full border px-2.5 py-0.5 text-xs capitalize', filter === f ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted-foreground hover:bg-accent')}
              >
                {f === 'all' ? 'Everything' : `${f}s`}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {events.isLoading ? (
            <Skeleton className="h-40" />
          ) : !events.data?.length ? (
            <EmptyState icon={History} title="Nothing here yet" />
          ) : (
            <ol className="relative ml-3 border-l border-border">
              {events.data.map((e) => {
                const meta = ICONS[e.event_type] ?? ICONS.note;
                return (
                  <li key={e.id} className="mb-5 ml-6 last:mb-0">
                    <span className={cn('absolute -left-3.5 flex size-7 items-center justify-center rounded-full ring-4 ring-card', meta.tone)}>
                      <meta.icon className="size-3.5" />
                    </span>
                    <p className="text-sm font-medium">{e.title}</p>
                    {e.description && <p className="mt-0.5 whitespace-pre-line text-sm text-muted-foreground">{e.description}</p>}
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {fmtDateTime(e.created_at)}
                      {e.author?.full_name ? ` · ${e.author.full_name}` : ''}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>
      {can.clinical && (
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Add a note</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (note.trim()) add.mutate(undefined);
              }}
              className="grid gap-3"
            >
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={5} placeholder="Progress note, family update, plan…" aria-label="Clinical note" />
              <Button type="submit" loading={add.isPending} disabled={!note.trim()}>Add to timeline</Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
