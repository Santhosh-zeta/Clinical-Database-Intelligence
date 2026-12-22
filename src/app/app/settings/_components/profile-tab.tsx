'use client';

import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap, useAction } from '@/lib/queries';
import { ROLE_LABEL } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Avatar } from '@/components/ui/misc';
import { SettingsSection } from './section';

export function ProfileTab() {
  const { user, profile, membership } = useOrg();

  const saveProfile = useAction(
    async (vars: { full_name: string; phone: string | null }) =>
      unwrap(await getSupabase().from('profiles').update(vars).eq('id', user.id).select('id').single()),
    { success: 'Profile updated', invalidate: [['session'], ['staff'], ['team']] },
  );

  const changePassword = useAction(
    async (vars: { password: string; confirm: string; form: HTMLFormElement }) => {
      if (vars.password.length < 8) throw new Error('Use at least 8 characters.');
      if (vars.password !== vars.confirm) throw new Error('The two passwords do not match.');
      const { error } = await getSupabase().auth.updateUser({ password: vars.password });
      if (error) throw new Error(error.message);
      return vars.form;
    },
    { success: 'Password changed', onSuccess: (form) => form.reset() },
  );

  const name = profile?.full_name ?? user.email ?? '';

  return (
    <div className="grid gap-6">
      <form
        key={profile?.updated_at}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const phone = String(fd.get('phone') ?? '').trim();
          saveProfile.mutate({ full_name: String(fd.get('full_name') ?? '').trim(), phone: phone || null });
        }}
      >
        <SettingsSection
          title="Your profile"
          description="Your name appears on notes, prescriptions, handovers and the audit log."
          footer={
            <Button type="submit" loading={saveProfile.isPending}>
              Save profile
            </Button>
          }
        >
          <div className="mb-5 flex items-center gap-3">
            <Avatar name={name} src={profile?.avatar_url} className="size-12 text-base" />
            <div className="min-w-0">
              <p className="truncate font-medium">{name}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {membership && <Badge tone="primary">{ROLE_LABEL[membership.role]}</Badge>}
                {membership?.title && <span className="text-xs text-muted-foreground">{membership.title}</span>}
              </div>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="profile-name">
              <Input id="profile-name" name="full_name" defaultValue={profile?.full_name ?? ''} required maxLength={120} autoComplete="name" />
            </Field>
            <Field label="Phone" htmlFor="profile-phone" hint="Optional. Visible to colleagues in this workspace.">
              <Input id="profile-phone" name="phone" type="tel" defaultValue={profile?.phone ?? ''} maxLength={30} autoComplete="tel" />
            </Field>
            <Field label="Email" htmlFor="profile-email" hint="Your sign-in email. Contact an admin to change it." className="sm:col-span-2">
              <Input id="profile-email" value={user.email ?? ''} readOnly disabled />
            </Field>
          </div>
        </SettingsSection>
      </form>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          changePassword.mutate({ password: String(fd.get('password') ?? ''), confirm: String(fd.get('confirm') ?? ''), form });
        }}
      >
        <SettingsSection
          title="Password"
          description="Use at least 8 characters. You stay signed in on this device after changing it."
          footer={
            <Button type="submit" variant="outline" loading={changePassword.isPending}>
              Change password
            </Button>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="New password" htmlFor="profile-password">
              <Input id="profile-password" name="password" type="password" required minLength={8} autoComplete="new-password" />
            </Field>
            <Field label="Confirm new password" htmlFor="profile-confirm">
              <Input id="profile-confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
            </Field>
          </div>
        </SettingsSection>
      </form>
    </div>
  );
}
