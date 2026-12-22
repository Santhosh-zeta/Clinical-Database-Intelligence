'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, FileClock, FilterX, ShieldAlert } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import type { Json } from '@/lib/supabase/database.types';
import { cn, fmtDate, fmtDateTime, titleCase } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { Avatar, Skeleton } from '@/components/ui/misc';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';

const PAGE_SIZE = 50;

// Tables with an audit trigger (see supabase/migrations/*_logic.sql).
const AUDITED_TABLES = [
  'patients',
  'admissions',
  'prescriptions',
  'memberships',
  'organization_settings',
  'invoices',
  'alerts',
  'lab_results',
] as const;

const ACTIONS = ['INSERT', 'UPDATE', 'DELETE'] as const;
type Action = (typeof ACTIONS)[number];

const ACTION_META: Record<Action, { label: string; tone: 'success' | 'info' | 'danger' }> = {
  INSERT: { label: 'Created', tone: 'success' },
  UPDATE: { label: 'Updated', tone: 'info' },
  DELETE: { label: 'Deleted', tone: 'danger' },
};

// Keys that change on every write and only add noise to a diff.
const NOISY_KEYS = new Set(['updated_at']);

type Filters = { table: string; action: string; from: string; to: string };
const EMPTY_FILTERS: Filters = { table: '', action: '', from: '', to: '' };

function useAuditLogs(orgId: string | null, filters: Filters, page: number, enabled: boolean) {
  return useQuery({
    queryKey: ['audit', orgId, filters, page],
    enabled: !!orgId && enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let q = getSupabase()
        .from('audit_logs')
        .select('id, table_name, record_id, action, old_data, new_data, created_at, actor:profiles!audit_logs_actor_id_fkey(id, full_name, email)', {
          count: 'exact',
        })
        .eq('organization_id', orgId!)
        .order('created_at', { ascending: false })
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      if (filters.table) q = q.eq('table_name', filters.table);
      if (filters.action) q = q.eq('action', filters.action);
      if (filters.from) q = q.gte('created_at', new Date(`${filters.from}T00:00:00`).toISOString());
      if (filters.to) q = q.lte('created_at', new Date(`${filters.to}T23:59:59.999`).toISOString());
      const { data, count, error } = await q;
      if (error) throw new Error(error.message);
      return { rows: data ?? [], count: count ?? 0 };
    },
  });
}

type AuditRow = NonNullable<ReturnType<typeof useAuditLogs>['data']>['rows'][number];

export function AuditLog() {
  const { orgId, can } = useOrg();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<AuditRow | null>(null);
  const logs = useAuditLogs(orgId, filters, page, can.viewAudit);

  if (!can.viewAudit) {
    return (
      <div className="animate-fade-in">
        <PageHeader title="Audit log" />
        <EmptyState icon={ShieldAlert} title="Admins only" description="The audit log is visible to workspace admins. Ask an admin if you need a change history." />
      </div>
    );
  }

  const set = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(0);
  };
  const hasFilters = Object.values(filters).some(Boolean);
  const total = logs.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const last = Math.min(total, (page + 1) * PAGE_SIZE);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Audit log" description="An append-only record of every change to clinical, billing and access data, written by the database itself." />

      <Card className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] lg:items-end">
          <Field label="Table" htmlFor="audit-table">
            <Select id="audit-table" value={filters.table} onChange={(e) => set({ table: e.target.value })}>
              <option value="">All tables</option>
              {AUDITED_TABLES.map((t) => (
                <option key={t} value={t}>
                  {titleCase(t)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Action" htmlFor="audit-action">
            <Select id="audit-action" value={filters.action} onChange={(e) => set({ action: e.target.value })}>
              <option value="">All actions</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {ACTION_META[a].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="From" htmlFor="audit-from">
            <Input id="audit-from" type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => set({ from: e.target.value })} />
          </Field>
          <Field label="To" htmlFor="audit-to">
            <Input id="audit-to" type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => set({ to: e.target.value })} />
          </Field>
          <Button variant="ghost" disabled={!hasFilters} onClick={() => set(EMPTY_FILTERS)}>
            <FilterX /> Clear
          </Button>
        </div>
      </Card>

      {logs.error && <ErrorState error={logs.error} className="mb-4" />}

      <Card>
        <CardContent className="p-0">
          {logs.isLoading ? (
            <div className="grid gap-2 p-5">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : !logs.data?.rows.length ? (
            <EmptyState
              className="m-5"
              icon={FileClock}
              title={hasFilters ? 'No changes match these filters' : 'No activity recorded yet'}
              description={hasFilters ? 'Widen the date range or clear the filters.' : 'Changes to patients, admissions, prescriptions, invoices and team access will appear here.'}
              action={
                hasFilters ? (
                  <Button size="sm" variant="outline" onClick={() => set(EMPTY_FILTERS)}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table className={cn(logs.isPlaceholderData && 'opacity-60 transition-opacity')}>
              <THead>
                <tr>
                  <TH className="pl-5">Actor</TH>
                  <TH>Action</TH>
                  <TH>Table</TH>
                  <TH className="hidden md:table-cell">Record</TH>
                  <TH className="pr-5 text-right">Time</TH>
                </tr>
              </THead>
              <TBody>
                {logs.data.rows.map((row) => (
                  <TR
                    key={row.id}
                    className="cursor-pointer"
                    tabIndex={0}
                    onClick={() => setSelected(row)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelected(row);
                      }
                    }}
                  >
                    <TD className="pl-5">
                      <Actor actor={row.actor} />
                    </TD>
                    <TD>
                      <ActionBadge action={row.action} />
                    </TD>
                    <TD className="whitespace-nowrap">{titleCase(row.table_name)}</TD>
                    <TD className="hidden max-w-64 md:table-cell">
                      <p className="truncate text-sm">{subjectOf(row) ?? <span className="text-muted-foreground">—</span>}</p>
                      {row.record_id && <p className="truncate font-mono text-[11px] text-muted-foreground">{row.record_id}</p>}
                    </TD>
                    <TD className="whitespace-nowrap pr-5 text-right text-muted-foreground tabular">{fmtDateTime(row.created_at)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
        {total > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-xs text-muted-foreground">
            <span className="tabular">
              {first}–{last} of {total.toLocaleString()}
            </span>
            <div className="flex items-center gap-2">
              <span className="tabular">
                Page {page + 1} of {pages}
              </span>
              <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft />
              </Button>
              <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
                <ChevronRight />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <DiffDialog row={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function Actor({ actor }: { actor: AuditRow['actor'] }) {
  if (!actor) {
    return <span className="text-sm text-muted-foreground">System</span>;
  }
  return (
    <div className="flex items-center gap-2">
      <Avatar name={actor.full_name ?? actor.email} className="size-6 text-[10px]" />
      <span className="truncate text-sm font-medium">{actor.full_name ?? actor.email}</span>
    </div>
  );
}

function ActionBadge({ action }: { action: string }) {
  const meta = ACTION_META[action as Action];
  return meta ? <Badge tone={meta.tone}>{meta.label}</Badge> : <Badge>{action}</Badge>;
}

type JsonRecord = Record<string, Json | undefined>;

function asRecord(value: Json | null): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/** A human-friendly label for the affected record, when the row carries one. */
function subjectOf(row: AuditRow): string | null {
  const data = { ...asRecord(row.old_data), ...asRecord(row.new_data) };
  for (const key of ['full_name', 'title', 'number', 'parameter', 'diagnosis', 'reason', 'dose', 'role']) {
    const v = data[key];
    if (typeof v === 'string' && v) return key === 'role' ? titleCase(v) : v;
  }
  return null;
}

function same(a: Json | undefined, b: Json | undefined) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function DiffDialog({ row, onClose }: { row: AuditRow | null; onClose: () => void }) {
  const before = asRecord(row?.old_data ?? null);
  const after = asRecord(row?.new_data ?? null);
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).sort();
  const shown = row?.action === 'UPDATE' ? keys.filter((k) => !NOISY_KEYS.has(k) && !same(before[k], after[k])) : keys;

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      {row && (
        <DialogContent
          size="xl"
          title={`${ACTION_META[row.action as Action]?.label ?? row.action} · ${titleCase(row.table_name)}`}
          description={`${row.actor?.full_name ?? 'System'} · ${fmtDate(row.created_at, 'dd MMM yyyy, HH:mm:ss')}${row.record_id ? ` · ${row.record_id}` : ''}`}
        >
          {shown.length === 0 ? (
            <EmptyState icon={FileClock} title="No field changes" description="Only bookkeeping fields such as the update time changed." />
          ) : (
            <div className="overflow-hidden rounded-lg border border-border">
              <Table className="table-fixed">
                <THead>
                  <tr className="bg-muted/50">
                    <TH className="w-44">Field</TH>
                    {row.action !== 'INSERT' && <TH>{row.action === 'UPDATE' ? 'Before' : 'Value'}</TH>}
                    {row.action !== 'DELETE' && <TH>{row.action === 'UPDATE' ? 'After' : 'Value'}</TH>}
                  </tr>
                </THead>
                <TBody>
                  {shown.map((k) => (
                    <TR key={k} className="hover:bg-transparent">
                      <TD className="align-top font-mono text-xs text-muted-foreground">{k}</TD>
                      {row.action !== 'INSERT' && (
                        <TD className={cn('align-top', row.action === 'UPDATE' && 'bg-danger-soft/40')}>
                          <JsonValue value={before[k]} />
                        </TD>
                      )}
                      {row.action !== 'DELETE' && (
                        <TD className={cn('align-top', row.action === 'UPDATE' && 'bg-success-soft/40')}>
                          <JsonValue value={after[k]} />
                        </TD>
                      )}
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
          {row.action === 'UPDATE' && shown.length > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              Showing {shown.length} changed field{shown.length === 1 ? '' : 's'}. Unchanged fields and the update timestamp are hidden.
            </p>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}

function JsonValue({ value }: { value: Json | undefined }) {
  if (value === null || value === undefined) return <span className="text-xs italic text-muted-foreground">empty</span>;
  if (typeof value === 'object') {
    return <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-xs scrollbar-thin">{JSON.stringify(value, null, 2)}</pre>;
  }
  return <span className="break-all font-mono text-xs">{String(value)}</span>;
}
