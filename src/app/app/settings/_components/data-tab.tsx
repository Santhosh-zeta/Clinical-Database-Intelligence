'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, DatabaseZap, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap, useAction } from '@/lib/queries';
import { ROLE_LABEL } from '@/lib/types';
import { fmtDate, titleCase } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/misc';
import { ReadOnlyNotice, SettingsSection } from './section';

async function countRows(table: 'patients' | 'wards' | 'admissions' | 'memberships', orgId: string) {
  const { count, error } = await getSupabase().from(table).select('id', { count: 'exact', head: true }).eq('organization_id', orgId);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export function DataTab() {
  const { org, orgId, membership, can } = useOrg();
  const qc = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const counts = useQuery({
    queryKey: ['settings', 'data-counts', orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const [patients, wards, admissions, members] = await Promise.all([
        countRows('patients', orgId!),
        countRows('wards', orgId!),
        countRows('admissions', orgId!),
        countRows('memberships', orgId!),
      ]);
      return { patients, wards, admissions, members };
    },
  });
  const empty = counts.data ? counts.data.patients === 0 && counts.data.wards === 0 : false;

  const seed = useAction(
    async () => unwrap(await getSupabase().rpc('seed_demo_data', { p_org: orgId! })) as { patients?: number; active_admissions?: number } | null,
    {
      success: (r) => `Demo hospital loaded: ${r?.patients ?? 0} patients, ${r?.active_admissions ?? 0} inpatients.`,
      onSuccess: async () => {
        setConfirmOpen(false);
        await qc.invalidateQueries();
      },
    },
  );

  async function copyId() {
    if (!orgId) return;
    try {
      await navigator.clipboard.writeText(orgId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Could not copy to the clipboard');
    }
  }

  return (
    <div className="grid gap-6">
      <SettingsSection title="Workspace" description="Identifiers and usage for this workspace. Your data lives in your own Supabase project, isolated per workspace by row-level security.">
        <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
          <Item label="Workspace">{org?.name ?? '—'}</Item>
          <Item label="Plan">
            <Badge tone="primary">{titleCase(org?.plan ?? 'starter')}</Badge>
          </Item>
          <Item label="Your role">{membership ? ROLE_LABEL[membership.role] : '—'}</Item>
          <Item label="Created">{fmtDate(org?.created_at)}</Item>
          <Item label="Workspace ID" className="sm:col-span-2">
            <span className="flex items-center gap-2">
              <code className="truncate rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{orgId}</code>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Copy workspace ID" onClick={copyId}>
                {copied ? <Check className="text-success" /> : <Copy />}
              </Button>
            </span>
          </Item>
        </dl>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(['patients', 'admissions', 'wards', 'members'] as const).map((k) => (
            <div key={k} className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">{titleCase(k)}</p>
              {counts.data ? <p className="mt-0.5 text-lg font-semibold tabular">{counts.data[k].toLocaleString()}</p> : <Skeleton className="mt-1 h-6 w-10" />}
            </div>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection
        title="Demo hospital"
        description="Fill an empty workspace with a realistic hospital: wards and beds, inpatients with vitals history, prescriptions, labs, appointments and invoices. Ideal for evaluation and training."
        footer={
          !can.manageSettings ? (
            <ReadOnlyNotice>Only workspace admins can load demo data.</ReadOnlyNotice>
          ) : (
            <>
              {counts.data && !empty && <ReadOnlyNotice>This workspace already has data, so demo data can&apos;t be added.</ReadOnlyNotice>}
              <Button onClick={() => setConfirmOpen(true)} disabled={!empty}>
                <Sparkles /> Load demo hospital
              </Button>
            </>
          )
        }
      >
        <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-4">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <DatabaseZap className="size-4" />
          </div>
          <div className="text-sm">
            <p className="font-medium">Only works on an empty workspace</p>
            <p className="mt-0.5 text-muted-foreground">
              To protect real records, demo data is refused once any patient or ward exists. Use a separate workspace if you want to explore alongside live data.
            </p>
          </div>
        </div>
      </SettingsSection>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent
          size="sm"
          title="Load the demo hospital?"
          description="This adds fictional wards, patients, admissions, vitals, prescriptions, labs and invoices to this workspace. It cannot be undone automatically."
        >
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button loading={seed.isPending} onClick={() => seed.mutate()}>
              <Sparkles /> Load demo data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Item({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}
