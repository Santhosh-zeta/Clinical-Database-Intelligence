'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { differenceInCalendarDays, format } from 'date-fns';
import {
  ArrowRight, BedDouble, CalendarDays, Clock, Droplets, FlaskConical, HeartPulse, MapPin, Pill, Receipt, Stethoscope, Thermometer, Wind,
} from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import type { Patient } from '@/lib/types';
import { age, fmtDate, timeAgo } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { PageHeader } from '@/components/app/page-header';
import { CareTeamNote, PatientGate } from './_components/patient';

export function PortalOverview() {
  return <PatientGate>{(patient) => <Overview patient={patient} />}</PatientGate>;
}

function useOverview(patient: Patient) {
  return useQuery({
    queryKey: ['portal', 'overview', patient.id],
    queryFn: async () => {
      const supabase = getSupabase();
      const now = new Date();
      const [admission, vitals, appointment, meds, labs, bills] = await Promise.all([
        supabase
          .from('admissions')
          .select('id, admitted_at, reason, diagnosis, ward:wards(name), bed:beds(label), attending:profiles!admissions_attending_id_fkey(full_name)')
          .eq('patient_id', patient.id)
          .eq('status', 'active')
          .maybeSingle(),
        supabase
          .from('vitals')
          .select('recorded_at, heart_rate, systolic_bp, diastolic_bp, spo2, temperature, respiratory_rate')
          .eq('patient_id', patient.id)
          .order('recorded_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('appointments')
          .select('id, scheduled_at, duration_minutes, reason, location, doctor:profiles!appointments_doctor_id_fkey(full_name)')
          .eq('patient_id', patient.id)
          .in('status', ['scheduled', 'checked_in'])
          .gte('scheduled_at', now.toISOString())
          .order('scheduled_at')
          .limit(1)
          .maybeSingle(),
        supabase.from('prescriptions').select('id', { count: 'exact', head: true }).eq('patient_id', patient.id).eq('status', 'active'),
        supabase.from('lab_orders').select('id', { count: 'exact', head: true }).eq('patient_id', patient.id).eq('status', 'completed'),
        supabase.from('invoices').select('id', { count: 'exact', head: true }).eq('patient_id', patient.id).eq('status', 'issued'),
      ]);
      for (const r of [admission, vitals, appointment, meds, labs, bills]) if (r.error) throw new Error(r.error.message);
      return {
        admission: admission.data,
        vitals: vitals.data,
        appointment: appointment.data,
        stayDays: admission.data ? differenceInCalendarDays(now, new Date(admission.data.admitted_at)) + 1 : null,
        greeting: now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening',
        counts: { meds: meds.count ?? 0, labs: labs.count ?? 0, bills: bills.count ?? 0 },
      };
    },
  });
}

function Overview({ patient }: { patient: Patient }) {
  const { org } = useOrg();
  const { data, isLoading, error } = useOverview(patient);
  useLiveRefresh(['vitals', 'admissions'], [['portal']], 2500);

  const firstName = patient.full_name.split(' ')[0];
  const years = age(patient.date_of_birth);

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={org?.name}
        title={data ? `${data.greeting}, ${firstName}` : `Hello, ${firstName}`}
        description="Here's a summary of your care. Everything here comes straight from your hospital record."
      />

      {error && <CareTeamNote className="mb-6">We couldn&apos;t load part of your summary right now. Please refresh the page in a moment.</CareTeamNote>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid gap-6 lg:col-span-2">
          {isLoading ? (
            <Skeleton className="h-44" />
          ) : data?.admission ? (
            <Card className="overflow-hidden border-primary/25">
              <div className="flex items-center gap-2 border-b border-primary/15 bg-primary-soft px-5 py-3 text-sm font-medium text-primary">
                <BedDouble className="size-4" /> You&apos;re currently staying with us
                {data.stayDays && <Badge tone="primary" className="ml-auto">Day {data.stayDays}</Badge>}
              </div>
              <CardContent className="grid gap-4 pt-5 sm:grid-cols-2 lg:grid-cols-4">
                <Fact label="Ward" value={data.admission.ward?.name ?? 'Being arranged'} />
                <Fact label="Bed" value={data.admission.bed?.label ?? 'Ask your nurse'} />
                <Fact label="Your doctor" value={data.admission.attending?.full_name ?? 'Being assigned'} />
                <Fact label="Admitted" value={fmtDate(data.admission.admitted_at, 'dd MMM yyyy, HH:mm')} />
                {(data.admission.diagnosis ?? data.admission.reason) && (
                  <div className="sm:col-span-2 lg:col-span-4">
                    <Fact label="Reason for your stay" value={data.admission.diagnosis ?? data.admission.reason ?? ''} />
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card className="p-5">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success">
                  <Stethoscope className="size-5" />
                </div>
                <div>
                  <p className="font-medium">You&apos;re not currently admitted</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">Your past visits, results and bills are still available below.</p>
                </div>
              </div>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Latest vital signs</CardTitle>
                <CardDescription>{data?.vitals ? `Measured ${timeAgo(data.vitals.recorded_at)}` : 'Your most recent measurements'}</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/portal/vitals">
                  History <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-20" />
                  ))}
                </div>
              ) : !data?.vitals ? (
                <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                  No measurements on your record yet. They&apos;ll appear here after your care team records them.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <Vital icon={HeartPulse} label="Heart rate" value={data.vitals.heart_rate} unit="bpm" />
                  <Vital
                    icon={Droplets}
                    label="Blood pressure"
                    value={data.vitals.systolic_bp != null ? `${data.vitals.systolic_bp}/${data.vitals.diastolic_bp ?? '–'}` : null}
                    unit="mmHg"
                  />
                  <Vital icon={Wind} label="Oxygen level" value={data.vitals.spo2 != null ? Number(data.vitals.spo2) : null} unit="%" />
                  <Vital icon={Thermometer} label="Temperature" value={data.vitals.temperature != null ? Number(data.vitals.temperature).toFixed(1) : null} unit="°C" />
                  <Vital icon={Wind} label="Breathing rate" value={data.vitals.respiratory_rate} unit="/min" />
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            <QuickLink href="/portal/medications" icon={Pill} title="Medications" detail={data ? `${data.counts.meds} active` : 'Your prescriptions'} />
            <QuickLink href="/portal/labs" icon={FlaskConical} title="Lab results" detail={data ? `${data.counts.labs} completed tests` : 'Your test results'} />
            <QuickLink href="/portal/appointments" icon={CalendarDays} title="Appointments" detail="Upcoming and past visits" />
            <QuickLink
              href="/portal/bills"
              icon={Receipt}
              title="Bills"
              detail={data ? (data.counts.bills ? `${data.counts.bills} awaiting payment` : 'All settled') : 'Invoices and payments'}
            />
          </div>
        </div>

        <div className="grid h-fit gap-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Next appointment</CardTitle>
                <CardDescription>Please arrive 10 minutes early</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-24" />
              ) : data?.appointment ? (
                <div className="flex gap-4">
                  <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-primary-soft py-2 text-primary">
                    <span className="text-[11px] font-medium uppercase">{format(new Date(data.appointment.scheduled_at), 'MMM')}</span>
                    <span className="text-xl font-semibold leading-tight tabular">{format(new Date(data.appointment.scheduled_at), 'd')}</span>
                  </div>
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{format(new Date(data.appointment.scheduled_at), 'EEEE, HH:mm')}</p>
                    {data.appointment.doctor?.full_name && <p className="text-muted-foreground">with {data.appointment.doctor.full_name}</p>}
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="size-3" /> {data.appointment.duration_minutes} min
                      {data.appointment.location && (
                        <>
                          <MapPin className="ml-2 size-3" /> {data.appointment.location}
                        </>
                      )}
                    </p>
                    {data.appointment.reason && <p className="mt-1 truncate text-xs">{data.appointment.reason}</p>}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Nothing booked. Contact the front desk if you need to see someone.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Your details</CardTitle>
                <CardDescription>Tell the front desk if anything here is wrong</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 text-sm">
                <Row label="Record number" value={<span className="font-mono text-xs">{patient.mrn}</span>} />
                <Row label="Date of birth" value={`${fmtDate(patient.date_of_birth)}${years != null ? ` (${years})` : ''}`} />
                <Row label="Blood group" value={patient.blood_group ?? 'Not recorded'} />
                <Row
                  label="Allergies"
                  value={patient.allergies ? <span className="font-medium text-danger">{patient.allergies}</span> : 'None recorded'}
                />
              </dl>
            </CardContent>
          </Card>

          <CareTeamNote>Your record is shared so you can follow your care. Please talk to your care team about anything that worries you.</CareTeamNote>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate font-medium">{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}

function Vital({ icon: Icon, label, value, unit }: { icon: typeof HeartPulse; label: string; value: React.ReactNode; unit: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </p>
      <p className="mt-1 text-lg font-semibold tabular">
        {value ?? '—'}
        {value != null && <span className="ml-1 text-xs font-normal text-muted-foreground">{unit}</span>}
      </p>
    </div>
  );
}

function QuickLink({ href, icon: Icon, title, detail }: { href: string; icon: typeof Pill; title: string; detail: string }) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-xs transition hover:border-primary/30 hover:bg-accent">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{detail}</span>
      </span>
      <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}
