'use client';

import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap, useAction } from '@/lib/queries';
import type { Enum } from '@/lib/types';
import { titleCase } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { ErrorState } from '@/components/app/empty-state';
import { ReadOnlyNotice, SettingsSection } from './section';

const ORG_TYPES: { value: Enum<'org_type'>; label: string }[] = [
  { value: 'hospital', label: 'Hospital' },
  { value: 'clinic', label: 'Clinic' },
  { value: 'diagnostic_center', label: 'Diagnostic centre' },
];

const TIMEZONES = [
  'Asia/Kolkata', 'Asia/Colombo', 'Asia/Dhaka', 'Asia/Kathmandu', 'Asia/Karachi', 'Asia/Dubai', 'Asia/Riyadh', 'Asia/Singapore',
  'Asia/Kuala_Lumpur', 'Asia/Jakarta', 'Asia/Bangkok', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney',
  'Pacific/Auckland', 'Africa/Nairobi', 'Africa/Lagos', 'Africa/Johannesburg', 'Africa/Cairo', 'Europe/London', 'Europe/Dublin',
  'Europe/Paris', 'Europe/Berlin', 'Europe/Madrid', 'Europe/Istanbul', 'America/New_York', 'America/Chicago', 'America/Denver',
  'America/Los_Angeles', 'America/Toronto', 'America/Mexico_City', 'America/Sao_Paulo', 'UTC',
];

export function OrganizationTab() {
  const { orgId, can, refresh } = useOrg();
  const { data: o, error } = useQuery({
    queryKey: ['settings', 'organization', orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('organizations').select('*').eq('id', orgId!).single();
      if (error) throw new Error(error.message);
      return data;
    },
  });

  const save = useAction(
    async (vars: { name: string; type: Enum<'org_type'>; timezone: string }) =>
      unwrap(await getSupabase().from('organizations').update(vars).eq('id', orgId!).select('id').single()),
    {
      success: 'Organization updated',
      invalidate: [['settings', 'organization']],
      onSuccess: () => {
        void refresh();
      },
    },
  );

  if (error) return <ErrorState error={error} />;
  if (!o) return <Skeleton className="h-80" />;

  const zones = TIMEZONES.includes(o.timezone) ? TIMEZONES : [o.timezone, ...TIMEZONES];
  const readOnly = !can.manageSettings;

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    save.mutate({
      name: String(fd.get('name') ?? '').trim(),
      type: String(fd.get('type')) as Enum<'org_type'>,
      timezone: String(fd.get('timezone')),
    });
  }

  return (
    <form key={o.updated_at} onSubmit={submit}>
      <SettingsSection
        title="Organization profile"
        description="How your hospital appears to staff and patients. The timezone is used for schedules and reports."
        footer={
          readOnly ? (
            <ReadOnlyNotice />
          ) : (
            <Button type="submit" loading={save.isPending}>
              Save changes
            </Button>
          )
        }
      >
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="org-name" className="sm:col-span-2">
            <Input id="org-name" name="name" defaultValue={o.name} required minLength={2} maxLength={120} />
          </Field>
          <Field label="Type" htmlFor="org-type">
            <Select id="org-type" name="type" defaultValue={o.type}>
              {ORG_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Timezone" htmlFor="org-timezone">
            <Select id="org-timezone" name="timezone" defaultValue={o.timezone}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z.replace(/_/g, ' ')}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Workspace URL" htmlFor="org-slug" hint="Set when the workspace was created and cannot be changed.">
            <Input id="org-slug" value={o.slug} readOnly disabled className="font-mono" />
          </Field>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Plan</span>
            <div className="flex h-9 items-center gap-2">
              <Badge tone="primary" className="px-2 py-1 text-xs">
                {titleCase(o.plan)}
              </Badge>
              <span className="text-xs text-muted-foreground">Contact us to change plans.</span>
            </div>
          </div>
        </fieldset>
      </SettingsSection>
    </form>
  );
}
