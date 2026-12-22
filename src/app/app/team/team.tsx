'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Ban, Mail, MailPlus, MoreHorizontal, Pencil, RotateCcw, Search, ShieldCheck, Trash2, UserCheck, UsersRound,
} from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap, useAction } from '@/lib/queries';
import { ROLE_LABEL, type AppRole } from '@/lib/types';
import { cn, fmtDate, timeAgo } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown';
import { Field, Input, Select } from '@/components/ui/input';
import { Avatar, Skeleton } from '@/components/ui/misc';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';

const STAFF_ROLES = (Object.keys(ROLE_LABEL) as AppRole[]).filter((r) => r !== 'patient');

const ROLE_TONE: Record<AppRole, 'primary' | 'info' | 'success' | 'warning' | 'neutral'> = {
  admin: 'primary',
  doctor: 'info',
  nurse: 'success',
  head_nurse: 'success',
  lab_tech: 'warning',
  receptionist: 'neutral',
  patient: 'neutral',
};

function useMembers(orgId: string | null) {
  return useQuery({
    queryKey: ['team', 'members', orgId],
    enabled: !!orgId,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('memberships')
          .select('id, role, title, is_active, created_at, user_id, department_id, profile:profiles(id, full_name, email, avatar_url), department:departments(id, name)')
          .eq('organization_id', orgId!)
          .neq('role', 'patient')
          .order('created_at'),
      ),
  });
}

function useInvitations(orgId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['team', 'invitations', orgId],
    enabled: !!orgId && enabled,
    queryFn: async () => {
      const rows = unwrap(
        await getSupabase()
          .from('invitations')
          .select('id, email, role, title, created_at, expires_at, patient:patients(full_name), inviter:profiles!invitations_invited_by_fkey(full_name)')
          .eq('organization_id', orgId!)
          .is('accepted_at', null)
          .order('created_at', { ascending: false }),
      );
      const now = Date.now();
      return rows.map((r) => ({ ...r, expired: new Date(r.expires_at).getTime() < now }));
    },
  });
}

function useDepartments(orgId: string | null) {
  return useQuery({
    queryKey: ['team', 'departments', orgId],
    enabled: !!orgId,
    staleTime: 5 * 60_000,
    queryFn: async () => unwrap(await getSupabase().from('departments').select('id, name').eq('organization_id', orgId!).order('name')),
  });
}

type Member = NonNullable<ReturnType<typeof useMembers>['data']>[number];
type Department = NonNullable<ReturnType<typeof useDepartments>['data']>[number];

export function Team() {
  const { orgId, can, membership } = useOrg();
  const members = useMembers(orgId);
  const invitations = useInvitations(orgId, can.manageTeam);
  const departments = useDepartments(orgId);
  const [term, setTerm] = useState('');
  const [role, setRole] = useState<AppRole | ''>('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);

  const rows = useMemo(() => {
    const t = term.trim().toLowerCase();
    return (members.data ?? [])
      .filter((m) => !role || m.role === role)
      .filter((m) => !t || (m.profile?.full_name ?? '').toLowerCase().includes(t) || (m.profile?.email ?? '').toLowerCase().includes(t))
      .sort((a, b) => Number(b.is_active) - Number(a.is_active) || (a.profile?.full_name ?? '').localeCompare(b.profile?.full_name ?? ''));
  }, [members.data, term, role]);

  const active = members.data?.filter((m) => m.is_active) ?? [];
  const pendingInvites = invitations.data?.filter((i) => i.role !== 'patient') ?? [];

  const toggleActive = useAction(
    async (m: Member) => unwrap(await getSupabase().from('memberships').update({ is_active: !m.is_active }).eq('id', m.id).select('id').single()),
    { success: 'Member updated', invalidate: [['team'], ['staff']] },
  );

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Team"
        description="Everyone with access to this workspace and what they can do."
        actions={
          can.manageTeam && (
            <Button onClick={() => setInviteOpen(true)}>
              <MailPlus /> Invite teammate
            </Button>
          )
        }
      />

      {members.error && <ErrorState error={members.error} className="mb-6" />}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard loading={members.isLoading} label="Active members" value={active.length} icon={UsersRound} />
        <StatCard loading={members.isLoading} label="Admins" value={active.filter((m) => m.role === 'admin').length} icon={ShieldCheck} tone="info" />
        <StatCard
          loading={members.isLoading}
          label="Clinicians"
          value={active.filter((m) => ['doctor', 'nurse', 'head_nurse'].includes(m.role)).length}
          icon={UserCheck}
          tone="success"
        />
        <StatCard
          loading={can.manageTeam && invitations.isLoading}
          label="Pending invites"
          value={can.manageTeam ? pendingInvites.length : '—'}
          icon={Mail}
          tone="warning"
          hint={can.manageTeam ? undefined : 'visible to admins'}
        />
      </div>

      <div className={cn('grid gap-6', can.manageTeam && 'xl:grid-cols-3')}>
        <Card className={cn(can.manageTeam && 'xl:col-span-2')}>
          <CardHeader className="flex-col sm:flex-row sm:items-center">
            <div>
              <CardTitle>Members</CardTitle>
              <CardDescription>{can.manageTeam ? 'Change roles, deactivate or remove access.' : 'Only admins can change roles or access.'}</CardDescription>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search name or email" className="pl-8" aria-label="Search members" />
              </div>
              <Select value={role} onChange={(e) => setRole(e.target.value as AppRole | '')} className="w-36" aria-label="Filter by role">
                <option value="">All roles</option>
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </Select>
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {members.isLoading ? (
              <div className="grid gap-2 px-5 pb-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <EmptyState
                className="mx-5 mb-3"
                icon={UsersRound}
                title={members.data?.length ? 'No members match your filters' : 'No teammates yet'}
                description={members.data?.length ? 'Try a different name or role.' : 'Invite doctors, nurses and front-desk staff to collaborate.'}
                action={
                  can.manageTeam && !members.data?.length ? (
                    <Button size="sm" onClick={() => setInviteOpen(true)}>
                      <MailPlus /> Invite teammate
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <Table>
                <THead>
                  <tr>
                    <TH className="pl-5">Member</TH>
                    <TH>Role</TH>
                    <TH className="hidden md:table-cell">Title</TH>
                    <TH className="hidden lg:table-cell">Department</TH>
                    <TH className="hidden sm:table-cell">Joined</TH>
                    {can.manageTeam && <TH className="w-10 pr-5"><span className="sr-only">Actions</span></TH>}
                  </tr>
                </THead>
                <TBody>
                  {rows.map((m) => (
                    <TR key={m.id} className={cn(!m.is_active && 'opacity-60')}>
                      <TD className="pl-5">
                        <div className="flex items-center gap-3">
                          <Avatar name={m.profile?.full_name ?? m.profile?.email} src={m.profile?.avatar_url} />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate font-medium">
                              {m.profile?.full_name ?? 'Unnamed user'}
                              {m.id === membership?.id && <Badge tone="primary">You</Badge>}
                              {!m.is_active && <Badge>Inactive</Badge>}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">{m.profile?.email}</p>
                          </div>
                        </div>
                      </TD>
                      <TD>
                        <Badge tone={ROLE_TONE[m.role]}>{ROLE_LABEL[m.role]}</Badge>
                      </TD>
                      <TD className="hidden text-muted-foreground md:table-cell">{m.title ?? '—'}</TD>
                      <TD className="hidden text-muted-foreground lg:table-cell">{m.department?.name ?? '—'}</TD>
                      <TD className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">{fmtDate(m.created_at)}</TD>
                      {can.manageTeam && (
                        <TD className="pr-5 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.profile?.full_name ?? 'member'}`}>
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                              <DropdownMenuItem onSelect={() => setEditing(m)}>
                                <Pencil /> Edit role & title
                              </DropdownMenuItem>
                              <DropdownMenuItem disabled={toggleActive.isPending} onSelect={() => toggleActive.mutate(m)}>
                                {m.is_active ? <Ban /> : <RotateCcw />}
                                {m.is_active ? 'Deactivate' : 'Reactivate'}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-danger [&_svg]:text-danger!" onSelect={() => setRemoving(m)}>
                                <Trash2 /> Remove from workspace
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TD>
                      )}
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {can.manageTeam && <InvitationsPanel query={invitations} onInvite={() => setInviteOpen(true)} />}
      </div>

      {can.manageTeam && (
        <>
          <InviteDialog
            open={inviteOpen}
            onOpenChange={setInviteOpen}
            orgId={orgId}
            memberEmails={(members.data ?? []).map((m) => m.profile?.email?.toLowerCase()).filter((e): e is string => !!e)}
          />
          <EditMemberDialog member={editing} onClose={() => setEditing(null)} departments={departments.data ?? []} />
          <RemoveMemberDialog member={removing} onClose={() => setRemoving(null)} />
        </>
      )}
    </div>
  );
}

function InvitationsPanel({ query, onInvite }: { query: ReturnType<typeof useInvitations>; onInvite: () => void }) {
  const revoke = useAction(async (id: string) => unwrap(await getSupabase().from('invitations').delete().eq('id', id).select('id')), {
    success: 'Invitation revoked',
    invalidate: [['team', 'invitations']],
  });

  return (
    <Card className="h-fit">
      <CardHeader>
        <div>
          <CardTitle>Pending invitations</CardTitle>
          <CardDescription>They&apos;ll join automatically when they sign up or sign in with this email.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {query.error && <ErrorState error={query.error} />}
        {query.isLoading ? (
          <div className="grid gap-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : !query.data?.length ? (
          <EmptyState
            icon={Mail}
            title="No pending invitations"
            description="Invite a colleague by email and pick their role."
            action={
              <Button size="sm" variant="outline" onClick={onInvite}>
                <MailPlus /> Invite teammate
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-2">
            {query.data.map((inv) => {
              const { expired } = inv;
              return (
                <li key={inv.id} className="flex items-start gap-3 rounded-lg border border-border p-3">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Mail className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{inv.email}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge tone={ROLE_TONE[inv.role]}>{ROLE_LABEL[inv.role]}</Badge>
                      {inv.title && <span className="text-xs text-muted-foreground">{inv.title}</span>}
                      {expired && <Badge tone="danger">Expired</Badge>}
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      {inv.role === 'patient' && inv.patient?.full_name ? `Portal access for ${inv.patient.full_name} · ` : ''}
                      Invited {timeAgo(inv.created_at)}
                      {inv.inviter?.full_name ? ` by ${inv.inviter.full_name}` : ''} · {expired ? 'expired' : 'expires'} {fmtDate(inv.expires_at)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Revoke invitation for ${inv.email}`}
                    disabled={revoke.isPending}
                    onClick={() => revoke.mutate(inv.id)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function InviteDialog({
  open,
  onOpenChange,
  orgId,
  memberEmails,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string | null;
  memberEmails: string[];
}) {
  const { user } = useOrg();
  const invite = useAction(
    async (vars: { email: string; role: AppRole; title: string | null }) => {
      if (memberEmails.includes(vars.email)) throw new Error('This person is already a member of the workspace.');
      const { data, error } = await getSupabase()
        .from('invitations')
        .insert({ organization_id: orgId!, email: vars.email, role: vars.role, title: vars.title, invited_by: user.id })
        .select('id')
        .single();
      if (error?.code === '23505') throw new Error('An invitation for this email is already pending.');
      return unwrap({ data, error });
    },
    { success: 'Invitation created', invalidate: [['team', 'invitations']], onSuccess: () => onOpenChange(false) },
  );

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get('title') ?? '').trim();
    invite.mutate({
      email: String(fd.get('email') ?? '').trim().toLowerCase(),
      role: String(fd.get('role')) as AppRole,
      title: title || null,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Invite a teammate" description="They'll join automatically when they sign up or sign in with this email.">
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Work email" htmlFor="invite-email">
            <Input id="invite-email" name="email" type="email" required autoComplete="off" placeholder="name@hospital.org" autoFocus />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Role" htmlFor="invite-role" hint="Controls what they can see and change.">
              <Select id="invite-role" name="role" defaultValue="nurse" required>
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Title" htmlFor="invite-title" hint="Optional, e.g. Consultant Cardiologist.">
              <Input id="invite-title" name="title" maxLength={80} />
            </Field>
          </div>
          <DialogFooter className="mt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={invite.isPending}>
              Send invite
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditMemberDialog({ member, onClose, departments }: { member: Member | null; onClose: () => void; departments: Department[] }) {
  const update = useAction(
    async (vars: { id: string; role: AppRole; title: string | null; department_id: string | null }) =>
      unwrap(
        await getSupabase()
          .from('memberships')
          .update({ role: vars.role, title: vars.title, department_id: vars.department_id })
          .eq('id', vars.id)
          .select('id')
          .single(),
      ),
    { success: 'Member updated', invalidate: [['team'], ['staff'], ['session']], onSuccess: onClose },
  );

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!member) return;
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get('title') ?? '').trim();
    const dept = String(fd.get('department') ?? '');
    update.mutate({ id: member.id, role: String(fd.get('role')) as AppRole, title: title || null, department_id: dept || null });
  }

  return (
    <Dialog open={!!member} onOpenChange={(o) => !o && onClose()}>
      {member && (
        <DialogContent title={`Edit ${member.profile?.full_name ?? 'member'}`} description={member.profile?.email ?? undefined}>
          <form key={member.id} onSubmit={submit} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Role" htmlFor="edit-role">
                <Select id="edit-role" name="role" defaultValue={member.role} required>
                  {STAFF_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Department" htmlFor="edit-department">
                <Select id="edit-department" name="department" defaultValue={member.department_id ?? ''}>
                  <option value="">None</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Title" htmlFor="edit-title" hint="Shown next to their name across the app.">
              <Input id="edit-title" name="title" defaultValue={member.title ?? ''} maxLength={80} />
            </Field>
            <DialogFooter className="mt-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={update.isPending}>
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}

function RemoveMemberDialog({ member, onClose }: { member: Member | null; onClose: () => void }) {
  const remove = useAction(async (id: string) => unwrap(await getSupabase().from('memberships').delete().eq('id', id).select('id')), {
    success: 'Member removed',
    invalidate: [['team'], ['staff']],
    onSuccess: onClose,
  });

  return (
    <Dialog open={!!member} onOpenChange={(o) => !o && onClose()}>
      {member && (
        <DialogContent
          size="sm"
          title="Remove from workspace?"
          description={`${member.profile?.full_name ?? 'This member'} will immediately lose access. Their past records and audit history stay intact.`}
        >
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate(member.id)}>
              <Trash2 /> Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
