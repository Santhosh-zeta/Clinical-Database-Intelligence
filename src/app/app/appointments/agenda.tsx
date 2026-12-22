'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { addDays, addMinutes, format, isToday } from 'date-fns';
import { CalendarCheck2, CalendarDays, CalendarX2, ChevronLeft, ChevronRight, Clock, LogIn, MapPin, MoreHorizontal, Plus, RotateCcw, Stethoscope, UserX, UsersRound, XCircle } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useStaff, unwrap } from '@/lib/queries';
import { age, cn, titleCase } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/input';
import { Avatar, Skeleton } from '@/components/ui/misc';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { EmptyState, ErrorState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/clinical-badges';
import { useNow } from '../labs/_components/use-now';
import { BookAppointmentDialog } from './book-dialog';
import { dayBounds, useDayAppointments, type Appointment } from './use-day-appointments';

type Status = 'scheduled' | 'checked_in' | 'completed' | 'cancelled' | 'no_show';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function Agenda() {
  const { orgId, can, user } = useOrg();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const now = useNow();
  const [today] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const requested = params.get('date');
  const day = requested && DAY_RE.test(requested) ? requested : today;
  const [doctorId, setDoctorId] = useState('');
  const [booking, setBooking] = useState(() => params.get('new') === '1');

  const doctors = useStaff(['doctor', 'admin']);
  const appointments = useDayAppointments(day);

  const goTo = (next: string) => {
    const sp = new URLSearchParams(params.toString());
    sp.delete('new');
    if (next === today) sp.delete('date');
    else sp.set('date', next);
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const shift = (delta: number) => goTo(format(addDays(dayBounds(day).start, delta), 'yyyy-MM-dd'));

  const list = useMemo(() => (appointments.data ?? []).filter((a) => !doctorId || a.doctor_id === doctorId), [appointments.data, doctorId]);
  const stats = useMemo(
    () => ({
      total: list.filter((a) => a.status !== 'cancelled').length,
      waiting: list.filter((a) => a.status === 'checked_in').length,
      completed: list.filter((a) => a.status === 'completed').length,
      missed: list.filter((a) => a.status === 'no_show' || a.status === 'cancelled').length,
    }),
    [list],
  );

  const setStatus = useAction(
    async ({ id, status }: { id: string; status: Status }) => {
      unwrap(await getSupabase().from('appointments').update({ status }).eq('id', id).eq('organization_id', orgId!).select('id').single());
      return status;
    },
    {
      success: (s) =>
        ({ checked_in: 'Patient checked in', completed: 'Visit completed', no_show: 'Marked as no-show', cancelled: 'Appointment cancelled', scheduled: 'Appointment restored' })[s],
      invalidate: [['appointments'], ['dashboard'], ['patients']],
    },
  );

  const viewingToday = day === today;
  const date = dayBounds(day).start;
  const closeBooking = (open: boolean) => {
    setBooking(open);
    if (!open && params.get('new')) goTo(day);
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Appointments"
        description="The outpatient day at a glance: who is booked, who has arrived and who has been seen."
        actions={
          can.book && (
            <Button onClick={() => setBooking(true)}>
              <Plus /> Book appointment
            </Button>
          )
        }
      />

      <Card className="mb-6 flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" onClick={() => shift(-1)} aria-label="Previous day">
            <ChevronLeft />
          </Button>
          <Button variant={viewingToday ? 'secondary' : 'outline'} size="sm" onClick={() => goTo(today)} disabled={viewingToday}>
            Today
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => shift(1)} aria-label="Next day">
            <ChevronRight />
          </Button>
          <div className="ml-1 min-w-0">
            <p className="truncate text-sm font-semibold">{format(date, 'EEEE, d MMMM yyyy')}</p>
            <p className="text-xs text-muted-foreground">{isToday(date) ? 'Today' : day < today ? 'Past day' : 'Upcoming'}</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input type="date" value={day} onChange={(e) => DAY_RE.test(e.target.value) && goTo(e.target.value)} className="sm:w-40" aria-label="Jump to date" />
          <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className="sm:w-52" aria-label="Filter by doctor">
            <option value="">All doctors</option>
            {doctors.data?.map((d) => (
              <option key={d.user_id} value={d.user_id}>
                {d.user_id === user.id ? `${d.profile?.full_name ?? 'Me'} (me)` : (d.profile?.full_name ?? 'Unnamed')}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard loading={appointments.isLoading} label="Booked" value={stats.total} icon={CalendarDays} />
        <StatCard loading={appointments.isLoading} label="Waiting" value={stats.waiting} icon={UsersRound} tone="info" hint="checked in, not yet seen" />
        <StatCard loading={appointments.isLoading} label="Seen" value={stats.completed} icon={CalendarCheck2} tone="success" />
        <StatCard loading={appointments.isLoading} label="No-show / cancelled" value={stats.missed} icon={CalendarX2} tone="warning" />
      </div>

      {appointments.error && <ErrorState error={appointments.error} className="mt-4" />}

      <Card className="mt-6 overflow-hidden">
        {appointments.isLoading ? (
          <div className="grid gap-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : list.length === 0 ? (
          <EmptyState
            className="m-4"
            icon={CalendarDays}
            title={doctorId ? 'No appointments for this doctor' : 'Nothing booked for this day'}
            description={doctorId ? 'Pick another doctor or day.' : 'Book a visit and it appears here in time order.'}
            action={
              can.book && (
                <Button size="sm" onClick={() => setBooking(true)}>
                  <Plus /> Book appointment
                </Button>
              )
            }
          />
        ) : (
          <ol className="divide-y divide-border">
            {list.map((a) => (
              <AgendaRow
                key={a.id}
                appt={a}
                late={viewingToday && a.status === 'scheduled' && new Date(a.scheduled_at).getTime() + 10 * 60_000 < now}
                canBook={can.book}
                pending={setStatus.isPending && setStatus.variables?.id === a.id}
                onStatus={(status) => setStatus.mutate({ id: a.id, status })}
              />
            ))}
          </ol>
        )}
      </Card>

      <BookAppointmentDialog open={booking} onOpenChange={closeBooking} day={day} />
    </div>
  );
}

function AgendaRow({ appt: a, late, canBook, pending, onStatus }: { appt: Appointment; late: boolean; canBook: boolean; pending: boolean; onStatus: (s: Status) => void }) {
  const start = new Date(a.scheduled_at);
  const closed = a.status === 'completed' || a.status === 'cancelled' || a.status === 'no_show';
  return (
    <li className={cn('grid gap-3 px-4 py-3 sm:grid-cols-[88px_minmax(0,1fr)_auto] sm:items-center', closed && a.status !== 'completed' && 'opacity-60')}>
      <div className="flex items-baseline gap-2 sm:block">
        <p className="text-base font-semibold tabular">{format(start, 'HH:mm')}</p>
        <p className="text-xs text-muted-foreground tabular">
          to {format(addMinutes(start, a.duration_minutes), 'HH:mm')} · {a.duration_minutes}m
        </p>
      </div>
      <div className="flex min-w-0 items-start gap-3">
        <Avatar name={a.patient?.full_name} className="mt-0.5" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/app/patients/${a.patient_id}`} className="truncate text-sm font-medium hover:underline">
              {a.patient?.full_name ?? 'Patient'}
            </Link>
            {a.patient && (
              <span className="text-xs text-muted-foreground">
                {a.patient.mrn} · {age(a.patient.date_of_birth)} y · {titleCase(a.patient.gender)}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">{a.reason ?? 'No reason given'}</p>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Stethoscope className="size-3" /> {a.doctor?.full_name ?? 'Unassigned'}
            </span>
            {a.location && (
              <span className="flex items-center gap-1">
                <MapPin className="size-3" /> {a.location}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:justify-end">
        {late && (
          <Badge tone="warning">
            <Clock /> Late
          </Badge>
        )}
        <StatusBadge status={a.status} />
        {canBook && (
          <>
            {a.status === 'scheduled' && (
              <Button size="sm" variant="outline" onClick={() => onStatus('checked_in')} loading={pending}>
                <LogIn /> Check in
              </Button>
            )}
            {a.status === 'checked_in' && (
              <Button size="sm" onClick={() => onStatus('completed')} loading={pending}>
                <CalendarCheck2 /> Complete
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="More actions" disabled={pending}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {a.status === 'scheduled' && (
                  <DropdownMenuItem onSelect={() => onStatus('no_show')}>
                    <UserX /> Mark no-show
                  </DropdownMenuItem>
                )}
                {a.status === 'checked_in' && (
                  <DropdownMenuItem onSelect={() => onStatus('scheduled')}>
                    <RotateCcw /> Undo check-in
                  </DropdownMenuItem>
                )}
                {closed ? (
                  <DropdownMenuItem onSelect={() => onStatus('scheduled')}>
                    <RotateCcw /> Restore to scheduled
                  </DropdownMenuItem>
                ) : (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-danger [&_svg]:text-danger" onSelect={() => onStatus('cancelled')}>
                      <XCircle /> Cancel appointment
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
    </li>
  );
}
