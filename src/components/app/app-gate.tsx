'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { OrgProvider, useSession } from '@/lib/org-context';
import { Logo } from './logo';
import { Spinner } from '@/components/ui/misc';
import { ErrorState } from './empty-state';

/** Loads the session + memberships once, then routes the user to the right surface. */
export function AppGate({ area, children }: { area: 'staff' | 'portal'; children: React.ReactNode }) {
  const { data, isLoading, error } = useSession();
  const router = useRouter();

  const staff = data?.memberships.filter((m) => m.role !== 'patient') ?? [];
  const patient = data?.memberships.filter((m) => m.role === 'patient') ?? [];
  const redirect = !data
    ? isLoading || error ? null : '/login'
    : data.memberships.length === 0
      ? '/onboarding'
      : area === 'staff' && staff.length === 0
        ? '/portal'
        : area === 'portal' && patient.length === 0
          ? '/app'
          : null;

  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  if (error) return <div className="p-8"><ErrorState error={error} /></div>;
  if (isLoading || !data || redirect) return <FullPageLoader />;

  const scoped = area === 'staff' ? staff : patient;
  return (
    <OrgProvider user={data.user} profile={data.profile} memberships={scoped}>
      {children}
    </OrgProvider>
  );
}

export function FullPageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <Logo />
      <Spinner className="text-primary" />
    </div>
  );
}
