'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCheck, Clock, Eye, Timer } from 'lucide-react';
import { cn, fmtDateTime, timeAgo } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { SeverityBadge, StatusBadge } from '@/components/app/clinical-badges';
import { AlertActions } from '@/components/app/alert-actions';
import { readMetadata, type AlertRow } from './data';

const TYPE_LABEL: Record<string, string> = { EWS: 'NEWS2', THRESHOLD: 'Threshold', TREND: 'Trend', MANUAL: 'Manual' };

const ACCENT: Record<string, string> = {
  critical: 'before:bg-danger',
  high: 'before:bg-danger/70',
  medium: 'before:bg-warning',
  low: 'before:bg-muted-foreground/40',
};

export function AlertCard({ alert: a, focused }: { alert: AlertRow; focused?: boolean }) {
  const meta = readMetadata(a.metadata);
  const open = a.status === 'active' || a.status === 'escalated';
  const location = [a.admission?.ward?.name, a.admission?.bed?.label].filter(Boolean).join(' · ');

  return (
    <Card
      id={`alert-${a.id}`}
      className={cn(
        'relative scroll-mt-24 overflow-hidden pl-1 transition-shadow before:absolute before:inset-y-0 before:left-0 before:w-1',
        ACCENT[a.severity],
        a.status === 'resolved' && 'opacity-80 before:bg-success/60',
        focused && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
      )}
    >
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <SeverityBadge severity={a.severity} />
            <StatusBadge status={a.status} />
            <Badge>{TYPE_LABEL[a.alert_type] ?? a.alert_type}</Badge>
            <span className="ml-1 inline-flex items-center gap-1 text-xs text-muted-foreground" title={fmtDateTime(a.triggered_at)}>
              <Clock className="size-3" /> {timeAgo(a.triggered_at)}
            </span>
          </div>

          <h3 className="mt-2 text-sm font-semibold">{a.title}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{a.message}</p>

          {a.patient && (
            <p className="mt-2 text-xs">
              <Link href={`/app/patients/${a.patient.id}`} className="font-medium text-primary hover:underline">
                {a.patient.full_name}
              </Link>
              <span className="text-muted-foreground">
                {' '}
                · {a.patient.mrn}
                {location && ` · ${location}`}
              </span>
            </p>
          )}

          {meta.components && (
            <div className="mt-3 flex flex-wrap gap-1.5" aria-label="NEWS2 component scores">
              {meta.components.map((c) => (
                <Badge key={c.key} tone={c.score >= 3 ? 'danger' : c.score > 0 ? 'warning' : 'neutral'} className={cn(c.score === 0 && 'opacity-70')}>
                  {c.label}
                  <span className="font-semibold tabular">{c.score}</span>
                </Badge>
              ))}
            </div>
          )}
          {meta.breaches.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {meta.breaches.map((b) => (
                <Badge key={b} tone="danger">
                  {b}
                </Badge>
              ))}
            </div>
          )}
          {meta.signals.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {meta.signals.map((s) => (
                <Badge key={s} tone="warning">
                  {s}
                </Badge>
              ))}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {open && a.response_deadline && <Countdown deadline={a.response_deadline} />}
            {a.acknowledged_at && (
              <span className="inline-flex items-center gap-1">
                <Eye className="size-3" /> Acknowledged by {a.acknowledger?.full_name ?? 'a clinician'} {timeAgo(a.acknowledged_at)}
              </span>
            )}
            {a.resolved_at && (
              <span className="inline-flex items-center gap-1">
                <CheckCheck className="size-3 text-success" /> Resolved by {a.resolver?.full_name ?? 'a clinician'} {timeAgo(a.resolved_at)}
              </span>
            )}
          </div>
          {a.resolution_note && <p className="mt-2 rounded-md bg-muted px-2.5 py-1.5 text-xs text-muted-foreground">“{a.resolution_note}”</p>}
        </div>

        <div className="shrink-0">
          <AlertActions alert={a} compact />
        </div>
      </div>
    </Card>
  );
}

/** Live response-window countdown; turns red once the deadline has passed. */
function Countdown({ deadline }: { deadline: string }) {
  const target = new Date(deadline).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const diff = target - now;
  const overdue = diff < 0;
  return (
    <span className={cn('inline-flex items-center gap-1 font-medium tabular', overdue ? 'text-danger' : diff < 5 * 60_000 ? 'text-warning' : 'text-foreground')}>
      <Timer className="size-3" />
      {overdue ? `Overdue by ${formatSpan(-diff)}` : `Respond within ${formatSpan(diff)}`}
    </span>
  );
}

function formatSpan(ms: number) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
