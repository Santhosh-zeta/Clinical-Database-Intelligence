'use client';

import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  Activity, AlertCircle, ArrowLeft, BedDouble, ClipboardList, FileText, FlaskConical, HeartPulse, History, LogIn, Mail, MoreHorizontal,
  Pencil, Phone, Pill, Stethoscope, UserRound,
} from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import { age, fmtDate, timeAgo, titleCase } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, Skeleton } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { EwsScore } from '@/components/app/clinical-badges';
import { PatientFormDialog } from '../_components/patient-form';
import { usePatient } from './use-patient';
import { OverviewTab } from './tabs/overview-tab';
import { VitalsTab } from './tabs/vitals-tab';
import { MedicationsTab } from './tabs/medications-tab';
import { LabsTab } from './tabs/labs-tab';
import { DiagnosesTab } from './tabs/diagnoses-tab';
import { TimelineTab } from './tabs/timeline-tab';
import { StaysTab } from './tabs/stays-tab';

const TABS = ['overview', 'vitals', 'medications', 'labs', 'diagnoses', 'timeline', 'stays'] as const;
type Tab = (typeof TABS)[number];

export function PatientChart() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { can } = useOrg();
  const { data, isLoading, error } = usePatient(id);
  const [editing, setEditing] = useState(false);
  const tabParam = params.get('tab') as Tab | null;
  const tab: Tab = tabParam && TABS.includes(tabParam) ? tabParam : 'overview';

  useLiveRefresh(['vitals', 'alerts', 'admissions', 'lab_orders'], [['patient', id]], 1500);

  const invite = useAction(
    async () => {
      const p = data!.patient!;
      return unwrap(
        await getSupabase()
          .from('invitations')
          .insert({ organization_id: p.organization_id, email: p.email!.toLowerCase(), role: 'patient', patient_id: p.id })
          .select('id')
          .single(),
      );
    },
    { success: 'Portal invitation created. They join when they sign up with this email.' },
  );

  if (error) return <ErrorState error={error} />;
  if (isLoading) return <ChartSkeleton />;
  if (!data?.patient) {
    return (
      <EmptyState
        icon={UserRound}
        title="Patient not found"
        description="This record doesn't exist or belongs to another workspace."
        action={<Button asChild size="sm"><Link href="/app/patients">Back to patients</Link></Button>}
      />
    );
  }

  const { patient, active } = data;
  const setTab = (t: string) => {
    const next = new URLSearchParams(params.toString());
    if (t === 'overview') next.delete('tab');
    else next.set('tab', t);
    router.replace(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false });
  };

  return (
    <div className="animate-fade-in">
      <Link href="/app/patients" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Patients
      </Link>

      <Card className="mb-6 overflow-hidden">
        <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <Avatar name={patient.full_name} className="size-14 text-lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-semibold tracking-tight">{patient.full_name}</h1>
                {active ? <Badge tone="info"><BedDouble /> Inpatient</Badge> : <Badge>Outpatient</Badge>}
                {patient.user_id && <Badge tone="primary">Portal access</Badge>}
              </div>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <span className="font-mono">{patient.mrn}</span>
                <span>{age(patient.date_of_birth)} y · {titleCase(patient.gender)}</span>
                <span>DOB {fmtDate(patient.date_of_birth)}</span>
                {patient.blood_group && <span>Blood {patient.blood_group}</span>}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {patient.allergies ? (
                  <Badge tone="danger" className="py-1">
                    <AlertCircle /> Allergies: {patient.allergies}
                  </Badge>
                ) : (
                  <Badge tone="success" className="py-1">No known allergies</Badge>
                )}
                {patient.chronic_conditions && <Badge tone="warning" className="py-1">{patient.chronic_conditions}</Badge>}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {patient.phone && <span className="inline-flex items-center gap-1"><Phone className="size-3" /> {patient.phone}</span>}
                {patient.email && <span className="inline-flex items-center gap-1"><Mail className="size-3" /> {patient.email}</span>}
                {patient.emergency_contact && <span>Emergency: {patient.emergency_contact}</span>}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-3 lg:w-80">
            {active ? (
              <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-3">
                <EwsScore score={active.latest_ews_score} category={active.latest_ews_category} size="lg" />
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{active.ward?.name ?? 'No ward'}{active.bed ? ` · ${active.bed.label}` : ''}</p>
                  <p className="truncate text-xs text-muted-foreground">{active.diagnosis ?? active.reason ?? 'No working diagnosis'}</p>
                  <p className="text-xs text-muted-foreground">
                    Admitted {timeAgo(active.admitted_at)}{active.attending?.full_name ? ` · ${active.attending.full_name}` : ''}
                  </p>
                </div>
              </div>
            ) : (
              can.admit && (
                <Button asChild variant="outline">
                  <Link href="/app/admissions?admit=1">
                    <LogIn /> Admit patient
                  </Link>
                </Button>
              )
            )}
            <div className="flex gap-2">
              {can.registerPatients && (
                <Button variant="outline" className="flex-1" onClick={() => setEditing(true)}>
                  <Pencil /> Edit details
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="More actions">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  {active && (
                    <DropdownMenuItem onSelect={() => router.push('/app/admissions')}>
                      <BedDouble /> Transfer or discharge
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onSelect={() => router.push('/app/appointments?new=1')}>
                    <ClipboardList /> Book appointment
                  </DropdownMenuItem>
                  {can.clinical && (
                    <DropdownMenuItem onSelect={() => router.push('/app/consults?new=1')}>
                      <Stethoscope /> Request consult
                    </DropdownMenuItem>
                  )}
                  {can.clinical && !patient.user_id && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem disabled={!patient.email || invite.isPending} onSelect={() => invite.mutate(undefined)}>
                        <Mail /> {patient.email ? 'Invite to patient portal' : 'Add an email to invite to portal'}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview"><Activity /> Overview</TabsTrigger>
          <TabsTrigger value="vitals"><HeartPulse /> Vitals</TabsTrigger>
          <TabsTrigger value="medications"><Pill /> Medications</TabsTrigger>
          <TabsTrigger value="labs"><FlaskConical /> Labs</TabsTrigger>
          <TabsTrigger value="diagnoses"><FileText /> Diagnoses</TabsTrigger>
          <TabsTrigger value="timeline"><History /> Timeline</TabsTrigger>
          <TabsTrigger value="stays"><BedDouble /> Stays & bills</TabsTrigger>
        </TabsList>
        <TabsContent value="overview"><OverviewTab record={data} onTab={setTab} /></TabsContent>
        <TabsContent value="vitals"><VitalsTab record={data} /></TabsContent>
        <TabsContent value="medications"><MedicationsTab record={data} /></TabsContent>
        <TabsContent value="labs"><LabsTab record={data} /></TabsContent>
        <TabsContent value="diagnoses"><DiagnosesTab record={data} /></TabsContent>
        <TabsContent value="timeline"><TimelineTab record={data} /></TabsContent>
        <TabsContent value="stays"><StaysTab record={data} /></TabsContent>
      </Tabs>

      {can.registerPatients && <PatientFormDialog open={editing} onOpenChange={setEditing} patient={patient} />}
    </div>
  );
}

function ChartSkeleton() {
  return (
    <div>
      <Skeleton className="mb-4 h-5 w-24" />
      <Skeleton className="mb-6 h-40 w-full rounded-xl" />
      <Skeleton className="mb-4 h-9 w-96" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-48" />
        <Skeleton className="h-48 md:col-span-2" />
      </div>
    </div>
  );
}
