import { Badge } from '@/components/ui/badge';
import type { AlertSeverity, AlertStatus, EwsCategory } from '@/lib/types';
import { cn, titleCase } from '@/lib/utils';

const EWS_TONE: Record<EwsCategory, 'success' | 'warning' | 'danger' | 'info'> = {
  low: 'success',
  medium: 'warning',
  high: 'danger',
  urgent: 'danger',
};

export function EwsBadge({ score, category, className }: { score?: number | null; category?: EwsCategory | null; className?: string }) {
  if (score == null || !category) return <Badge className={className}>No obs</Badge>;
  return (
    <Badge tone={EWS_TONE[category]} className={cn(category === 'urgent' && 'animate-pulse-ring', className)}>
      NEWS2 {score}
      <span className="opacity-70">· {titleCase(category)}</span>
    </Badge>
  );
}

export function EwsScore({ score, category, size = 'md' }: { score?: number | null; category?: EwsCategory | null; size?: 'sm' | 'md' | 'lg' }) {
  const color =
    !category ? 'bg-muted text-muted-foreground' : category === 'low' ? 'bg-success-soft text-success' : category === 'medium' ? 'bg-warning-soft text-warning' : 'bg-danger-soft text-danger';
  const dims = { sm: 'size-7 text-xs', md: 'size-9 text-sm', lg: 'size-14 text-xl' }[size];
  return (
    <div className={cn('flex shrink-0 items-center justify-center rounded-lg font-semibold tabular', color, dims, category === 'urgent' && 'animate-pulse-ring')} title={category ? `NEWS2 ${score} (${category})` : 'No observations'}>
      {score ?? '–'}
    </div>
  );
}

const SEV_TONE: Record<AlertSeverity, 'neutral' | 'info' | 'warning' | 'danger'> = {
  low: 'neutral',
  medium: 'warning',
  high: 'danger',
  critical: 'danger',
};
export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  return (
    <Badge tone={SEV_TONE[severity]} className={cn(severity === 'critical' && 'font-semibold uppercase tracking-wide')}>
      {titleCase(severity)}
    </Badge>
  );
}

const STATUS_TONE: Record<string, 'neutral' | 'info' | 'warning' | 'danger' | 'success' | 'primary'> = {
  active: 'danger',
  escalated: 'danger',
  acknowledged: 'warning',
  resolved: 'success',
  available: 'success',
  occupied: 'info',
  cleaning: 'warning',
  maintenance: 'neutral',
  discharged: 'neutral',
  transferred: 'neutral',
  deceased: 'neutral',
  ordered: 'info',
  collected: 'warning',
  in_progress: 'warning',
  completed: 'success',
  cancelled: 'neutral',
  scheduled: 'info',
  checked_in: 'primary',
  no_show: 'neutral',
  pending: 'warning',
  accepted: 'info',
  declined: 'neutral',
  draft: 'neutral',
  issued: 'warning',
  paid: 'success',
  void: 'neutral',
  on_hold: 'warning',
  dispatched: 'warning',
  en_route: 'danger',
  at_hospital: 'info',
  offline: 'neutral',
  given: 'success',
  held: 'warning',
  refused: 'danger',
  missed: 'danger',
  routine: 'neutral',
  urgent: 'warning',
  stat: 'danger',
  emergent: 'danger',
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge tone={STATUS_TONE[status] ?? 'neutral'} className={className}>
      {titleCase(status)}
    </Badge>
  );
}
