'use client';

import { useQuery } from '@tanstack/react-query';
import { Info, UserRoundX } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import type { Patient } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState, ErrorState } from '@/components/app/empty-state';

/** The signed-in user's own patient record in the current organization (RLS limits it to theirs). */
export function useMyPatient() {
  const { orgId, user } = useOrg();
  return useQuery({
    queryKey: ['portal', 'patient', orgId, user.id],
    enabled: !!orgId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('patients')
        .select('*')
        .eq('organization_id', orgId!)
        .eq('user_id', user.id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

/** Renders its children only once the patient record is known; handles loading, errors and unlinked accounts. */
export function PatientGate({ children }: { children: (patient: Patient) => React.ReactNode }) {
  const { data, error, isLoading } = useMyPatient();
  if (error) return <ErrorState error={error} />;
  if (isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (!data) {
    return (
      <EmptyState
        icon={UserRoundX}
        title="Your record isn't linked yet"
        description="Your account is set up, but it hasn't been connected to your medical record. Please ask the hospital's front desk to send you a portal invitation for this email address."
      />
    );
  }
  return <>{children(data as Patient)}</>;
}

/** Gentle reminder that numbers need context from clinicians. */
export function CareTeamNote({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-2.5 rounded-xl border border-info/20 bg-info-soft px-4 py-3 text-sm text-info', className)}>
      <Info className="mt-0.5 size-4 shrink-0" />
      <p>{children ?? 'These results are shared so you can follow your care. Please discuss what they mean for you with your care team before making any changes.'}</p>
    </div>
  );
}
