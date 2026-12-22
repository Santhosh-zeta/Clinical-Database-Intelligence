'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Hospital, Microscope, Sparkles, Stethoscope } from 'lucide-react';
import { toast } from 'sonner';
import { getSupabase } from '@/lib/supabase/client';
import { useSession } from '@/lib/org-context';
import { ROLE_LABEL, type AppRole } from '@/lib/types';
import { cn, errorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/misc';
import { Logo } from '@/components/app/logo';
import { FullPageLoader } from '@/components/app/app-gate';

const TYPES = [
  { value: 'hospital', label: 'Hospital', icon: Hospital },
  { value: 'clinic', label: 'Clinic', icon: Stethoscope },
  { value: 'diagnostic_center', label: 'Diagnostic centre', icon: Microscope },
] as const;

export function Onboarding() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const { data: session, isLoading } = useSession();
  const [type, setType] = useState<(typeof TYPES)[number]['value']>('hospital');
  const [demo, setDemo] = useState(true);
  const [busy, setBusy] = useState(false);
  const forceNew = params.get('new') === '1';

  const { data: invites = [] } = useQuery({
    queryKey: ['my-invitations'],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('my_pending_invitations');
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!forceNew && session && session.memberships.length > 0) {
      router.replace(session.memberships.some((m) => m.role !== 'patient') ? '/app' : '/portal');
    }
  }, [session, forceNew, router]);

  if (isLoading) return <FullPageLoader />;

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name')).trim();
    setBusy(true);
    try {
      const supabase = getSupabase();
      const { data: orgId, error } = await supabase.rpc('create_organization', { p_name: name, p_type: type });
      if (error) throw error;
      window.localStorage.setItem('intellicare.org', orgId);
      if (demo) {
        const { error: seedErr } = await supabase.rpc('seed_demo_data', { p_org: orgId });
        if (seedErr) toast.error(`Workspace created, but demo data failed: ${seedErr.message}`);
      }
      await qc.invalidateQueries({ queryKey: ['session'] });
      toast.success(`${name} is ready`);
      router.replace('/app');
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  }

  async function accept() {
    setBusy(true);
    const { error } = await getSupabase().rpc('accept_invitations');
    if (error) {
      toast.error(error.message);
      setBusy(false);
      return;
    }
    await qc.invalidateQueries({ queryKey: ['session'] });
    router.replace(invites.every((i) => i.role === 'patient') ? '/portal' : '/app');
  }

  const firstName = (session?.profile?.full_name ?? '').split(/\s+/).find((p) => p && !/^(dr|prof|mr|mrs|ms)\.?$/i.test(p));

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary-soft/60 to-background">
      <div className="mx-auto flex max-w-xl flex-col px-6 py-10">
        <Link href="/" className="w-fit">
          <Logo />
        </Link>
        <h1 className="mt-10 text-3xl font-semibold tracking-tight">{firstName ? `Welcome, ${firstName}` : 'Welcome to IntelliCare'}</h1>
        <p className="mt-2 text-muted-foreground">Set up a workspace for your hospital or clinic. You can invite your team right after.</p>

        {invites.length > 0 && (
          <Card className="mt-8 p-5">
            <p className="text-sm font-semibold">You&apos;ve been invited</p>
            <ul className="mt-3 grid gap-2">
              {invites.map((i) => (
                <li key={i.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
                  <Building2 className="size-4 text-primary" />
                  <span className="flex-1 text-sm font-medium">{i.organization_name}</span>
                  <span className="text-xs text-muted-foreground">as {ROLE_LABEL[i.role as AppRole]}</span>
                </li>
              ))}
            </ul>
            <Button className="mt-4 w-full" onClick={accept} loading={busy}>
              Join {invites.length > 1 ? 'workspaces' : invites[0].organization_name}
            </Button>
          </Card>
        )}

        <Card className="mt-6 p-6">
          <form onSubmit={create} className="grid gap-5">
            <Field label="Organization name" htmlFor="name">
              <Input id="name" name="name" required minLength={2} maxLength={120} placeholder="e.g. Sunrise Multispeciality Hospital" />
            </Field>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Type</span>
              <div className="grid grid-cols-3 gap-2">
                {TYPES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setType(t.value)}
                    className={cn(
                      'flex flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-xs font-medium transition',
                      type === t.value ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:bg-accent',
                    )}
                  >
                    <t.icon className="size-5" />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-start gap-3 rounded-lg border border-border bg-muted/50 p-3">
              <Switch checked={demo} onCheckedChange={setDemo} className="mt-0.5" />
              <span>
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Sparkles className="size-3.5 text-primary" /> Load a demo hospital
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  5 wards, 42 beds, 32 patients with live vitals, labs, consults and invoices. Great for a first look; you can start clean instead.
                </span>
              </span>
            </label>
            <Button type="submit" size="lg" loading={busy}>
              Create workspace
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
