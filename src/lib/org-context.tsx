'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { getSupabase } from '@/lib/supabase/client';
import { permissionsFor, type Permissions } from '@/lib/permissions';
import type { AppRole, Membership, Organization, Profile } from '@/lib/types';

const STORAGE_KEY = 'intellicare.org';

type OrgContextValue = {
  user: User;
  profile: Profile | null;
  memberships: Membership[];
  membership: Membership | null;
  org: Organization | null;
  orgId: string | null;
  role: AppRole | undefined;
  can: Permissions;
  switchOrg: (orgId: string) => void;
  refresh: () => Promise<void>;
};

const OrgContext = createContext<OrgContextValue | null>(null);

export function useSession() {
  return useQuery({
    queryKey: ['session'],
    queryFn: async () => {
      const supabase = getSupabase();
      const { data } = await supabase.auth.getUser();
      if (!data.user) return null;
      // Joining any organization the user was invited to happens on first load.
      await supabase.rpc('accept_invitations');
      const [{ data: profile }, { data: memberships }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', data.user.id).maybeSingle(),
        supabase
          .from('memberships')
          .select('*, organizations(*)')
          .eq('user_id', data.user.id)
          .eq('is_active', true)
          .order('created_at'),
      ]);
      return { user: data.user, profile: profile ?? null, memberships: (memberships ?? []) as Membership[] };
    },
    staleTime: 5 * 60_000,
  });
}

export function OrgProvider({
  user,
  profile,
  memberships,
  children,
}: {
  user: User;
  profile: Profile | null;
  memberships: Membership[];
  children: React.ReactNode;
}) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the persisted choice once on mount
    setSelected(window.localStorage.getItem(STORAGE_KEY));
  }, []);

  const membership = useMemo(() => {
    return memberships.find((m) => m.organization_id === selected) ?? memberships.find((m) => m.role !== 'patient') ?? memberships[0] ?? null;
  }, [memberships, selected]);

  const switchOrg = useCallback(
    (orgId: string) => {
      window.localStorage.setItem(STORAGE_KEY, orgId);
      setSelected(orgId);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' });
    },
    [qc],
  );

  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ['session'] });
  }, [qc]);

  const value = useMemo<OrgContextValue>(
    () => ({
      user,
      profile,
      memberships,
      membership,
      org: membership?.organizations ?? null,
      orgId: membership?.organization_id ?? null,
      role: membership?.role,
      can: permissionsFor(membership?.role),
      switchOrg,
      refresh,
    }),
    [user, profile, memberships, membership, switchOrg, refresh],
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg() {
  const ctx = useContext(OrgContext);
  if (!ctx) throw new Error('useOrg must be used inside <OrgProvider>');
  return ctx;
}

/** Narrowed helper for pages that always run inside an organization. */
export function useOrgId() {
  const { orgId } = useOrg();
  if (!orgId) throw new Error('No organization selected');
  return orgId;
}
