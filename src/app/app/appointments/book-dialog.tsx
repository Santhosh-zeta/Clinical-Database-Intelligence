'use client';

import { useMemo, useState } from 'react';
import { addMinutes, format } from 'date-fns';
import { AlertTriangle } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useStaff, unwrap } from '@/lib/queries';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { PatientPicker, type PickedPatient } from '../labs/_components/patient-picker';
import { useDayAppointments } from './use-day-appointments';

const DURATIONS = [10, 15, 20, 30, 45, 60, 90];

function defaultTime(day: string) {
  const now = new Date();
  if (format(now, 'yyyy-MM-dd') !== day) return '09:00';
  const next = new Date(now);
  next.setMinutes(Math.ceil((now.getMinutes() + 1) / 15) * 15, 0, 0);
  return format(next, 'HH:mm');
}

export function BookAppointmentDialog({ open, onOpenChange, day }: { open: boolean; onOpenChange: (open: boolean) => void; day: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" title="Book appointment" description="Schedule an outpatient visit. The patient's timeline records the booking.">
        {open && <BookForm day={day} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function BookForm({ day: initialDay, onDone }: { day: string; onDone: () => void }) {
  const { orgId, user, role } = useOrg();
  const doctors = useStaff(['doctor', 'admin']);
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [doctorId, setDoctorId] = useState(role === 'doctor' ? user.id : '');
  const [day, setDay] = useState(initialDay);
  const [time, setTime] = useState(() => defaultTime(initialDay));
  const [duration, setDuration] = useState(20);
  const [reason, setReason] = useState('');
  const [location, setLocation] = useState('');

  const sameDay = useDayAppointments(day);
  const clash = useMemo(() => {
    if (!doctorId || !/^\d{2}:\d{2}$/.test(time)) return null;
    const start = new Date(`${day}T${time}:00`).getTime();
    const end = start + duration * 60_000;
    return (
      (sameDay.data ?? []).find((a) => {
        if (a.doctor_id !== doctorId || a.status === 'cancelled' || a.status === 'no_show') return false;
        const s = new Date(a.scheduled_at).getTime();
        return s < end && s + a.duration_minutes * 60_000 > start;
      }) ?? null
    );
  }, [sameDay.data, doctorId, day, time, duration]);

  const book = useAction(
    async () => {
      if (!patient || !orgId) throw new Error('Choose a patient');
      const scheduled = new Date(`${day}T${time}:00`);
      if (Number.isNaN(scheduled.getTime())) throw new Error('Enter a valid date and time');
      unwrap(
        await getSupabase()
          .from('appointments')
          .insert({
            organization_id: orgId,
            patient_id: patient.id,
            doctor_id: doctorId || null,
            scheduled_at: scheduled.toISOString(),
            duration_minutes: duration,
            reason: reason.trim() || null,
            location: location.trim() || null,
          })
          .select('id')
          .single(),
      );
    },
    { success: 'Appointment booked', invalidate: [['appointments'], ['dashboard'], ['patients']], onSuccess: onDone },
  );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        book.mutate(undefined);
      }}
    >
      <PatientPicker value={patient} onChange={setPatient} autoFocus />

      <Field label="Doctor" htmlFor="appt-doctor">
        <Select id="appt-doctor" value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required disabled={doctors.isLoading}>
          <option value="" disabled>
            {doctors.isLoading ? 'Loading doctors…' : 'Choose a doctor'}
          </option>
          {doctors.data?.map((d) => (
            <option key={d.user_id} value={d.user_id}>
              {d.profile?.full_name ?? d.profile?.email ?? 'Unnamed'}
              {d.title ? ` · ${d.title}` : ''}
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Field label="Date" htmlFor="appt-date">
          <Input id="appt-date" type="date" value={day} onChange={(e) => setDay(e.target.value)} required />
        </Field>
        <Field label="Time" htmlFor="appt-time">
          <Input id="appt-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} step={300} required />
        </Field>
        <Field label="Duration" htmlFor="appt-duration" className="col-span-2 sm:col-span-1">
          <Select id="appt-duration" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
            {DURATIONS.map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {clash && (
        <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>
            Overlaps with {clash.patient?.full_name ?? 'another patient'} at {format(new Date(clash.scheduled_at), 'HH:mm')}–
            {format(addMinutes(new Date(clash.scheduled_at), clash.duration_minutes), 'HH:mm')}. You can still book it.
          </span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reason" htmlFor="appt-reason">
          <Input id="appt-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Post-discharge review" maxLength={200} />
        </Field>
        <Field label="Location" htmlFor="appt-location">
          <Input id="appt-location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. OPD Room 2" maxLength={100} />
        </Field>
      </div>

      <DialogFooter className="mt-2">
        <Button type="button" variant="outline" onClick={onDone} disabled={book.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={book.isPending} disabled={!patient || !doctorId}>
          Book appointment
        </Button>
      </DialogFooter>
    </form>
  );
}
