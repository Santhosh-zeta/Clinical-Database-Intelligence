'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, unwrap } from '@/lib/queries';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { IDLE_STATUSES, STATUSES, VEHICLE_TYPES, statusOf, type Ambulance, type AmbulanceStatus, type VehicleType } from './shared';

const INVALIDATE = [['ambulances']];

type Draft = {
  call_sign: string;
  vehicle_type: VehicleType;
  status: AmbulanceStatus;
  crew: string;
  patient_name: string;
  destination: string;
  eta_minutes: string;
  lat: string;
  lng: string;
};

function toDraft(a?: Ambulance): Draft {
  return {
    call_sign: a?.call_sign ?? '',
    vehicle_type: (a?.vehicle_type as VehicleType) ?? 'BLS',
    status: a ? statusOf(a) : 'available',
    crew: a?.crew ?? '',
    patient_name: a?.patient_name ?? '',
    destination: a?.destination ?? '',
    eta_minutes: a?.eta_minutes != null ? String(a.eta_minutes) : '',
    lat: a?.lat != null ? String(a.lat) : '',
    lng: a?.lng != null ? String(a.lng) : '',
  };
}

function num(v: string) {
  return v.trim() === '' ? null : Number(v);
}

function fromDraft(d: Draft) {
  const idle = IDLE_STATUSES.includes(d.status);
  return {
    call_sign: d.call_sign.trim().toUpperCase(),
    vehicle_type: d.vehicle_type,
    status: d.status,
    crew: d.crew.trim() || null,
    patient_name: idle ? null : d.patient_name.trim() || null,
    destination: idle ? null : d.destination.trim() || null,
    eta_minutes: idle ? null : num(d.eta_minutes),
    lat: num(d.lat),
    lng: num(d.lng),
  };
}

export function VehicleDialog({ open, vehicle, onClose }: { open: boolean; vehicle?: Ambulance; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {open && (
        <DialogContent
          title={vehicle ? `Edit ${vehicle.call_sign}` : 'Add vehicle'}
          description={vehicle ? 'Update the crew, current job or position.' : 'Register a vehicle in your fleet. Positions are optional and drive the fleet map.'}
          size="lg"
        >
          <VehicleForm vehicle={vehicle} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function VehicleForm({ vehicle, onDone }: { vehicle?: Ambulance; onDone: () => void }) {
  const { orgId, can } = useOrg();
  const [d, setD] = useState<Draft>(() => toDraft(vehicle));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }));
  const idle = IDLE_STATUSES.includes(d.status);

  const save = useAction(
    async () => {
      const values = fromDraft(d);
      const supabase = getSupabase();
      if (vehicle) return unwrap(await supabase.from('ambulances').update(values).eq('id', vehicle.id));
      return unwrap(await supabase.from('ambulances').insert({ ...values, organization_id: orgId! }));
    },
    { success: vehicle ? 'Vehicle updated' : `${d.call_sign.trim().toUpperCase()} added to the fleet`, invalidate: INVALIDATE, onSuccess: onDone },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
      className="grid gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Call sign" htmlFor="v-call">
          <Input
            id="v-call"
            required
            maxLength={20}
            value={d.call_sign}
            onChange={(e) => set('call_sign', e.target.value)}
            placeholder="e.g. AMB-04"
            className="font-mono uppercase"
            disabled={!!vehicle && !can.manageFacility}
          />
        </Field>
        <Field label="Type" htmlFor="v-type">
          <Select id="v-type" value={d.vehicle_type} onChange={(e) => set('vehicle_type', e.target.value as VehicleType)}>
            {VEHICLE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status" htmlFor="v-status">
          <Select id="v-status" value={d.status} onChange={(e) => set('status', e.target.value as AmbulanceStatus)}>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Crew" htmlFor="v-crew">
        <Input id="v-crew" value={d.crew} onChange={(e) => set('crew', e.target.value)} placeholder="e.g. R. Kumar (paramedic), S. Iyer (EMT)" />
      </Field>

      <fieldset disabled={idle} className="grid gap-4 rounded-lg border border-border p-4 disabled:opacity-60 sm:grid-cols-3">
        <legend className="px-1 text-xs font-medium text-muted-foreground">Current job{idle && ' — cleared while available or offline'}</legend>
        <Field label="Patient" htmlFor="v-patient">
          <Input id="v-patient" value={d.patient_name} onChange={(e) => set('patient_name', e.target.value)} placeholder="Name or description" />
        </Field>
        <Field label="Destination" htmlFor="v-dest">
          <Input id="v-dest" value={d.destination} onChange={(e) => set('destination', e.target.value)} placeholder="e.g. Emergency bay 2" />
        </Field>
        <Field label="ETA (minutes)" htmlFor="v-eta">
          <Input id="v-eta" type="number" min={0} max={600} value={d.eta_minutes} onChange={(e) => set('eta_minutes', e.target.value)} />
        </Field>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Latitude" htmlFor="v-lat">
          <Input id="v-lat" type="number" step="0.000001" min={-90} max={90} value={d.lat} onChange={(e) => set('lat', e.target.value)} placeholder="e.g. 12.9716" />
        </Field>
        <Field label="Longitude" htmlFor="v-lng">
          <Input id="v-lng" type="number" step="0.000001" min={-180} max={180} value={d.lng} onChange={(e) => set('lng', e.target.value)} placeholder="e.g. 77.5946" />
        </Field>
      </div>

      <DialogFooter className="mt-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {vehicle ? 'Save changes' : (
            <>
              <Plus /> Add vehicle
            </>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function RemoveVehicleDialog({ vehicle, onClose }: { vehicle: Ambulance | null; onClose: () => void }) {
  const remove = useAction(async (id: string) => unwrap(await getSupabase().from('ambulances').delete().eq('id', id)), {
    success: 'Vehicle removed from the fleet',
    invalidate: INVALIDATE,
    onSuccess: onClose,
  });
  return (
    <Dialog open={!!vehicle} onOpenChange={(o) => !o && onClose()}>
      {vehicle && (
        <DialogContent title={`Remove ${vehicle.call_sign}?`} description="The vehicle and its current job details are deleted. This cannot be undone." size="sm">
          <DialogFooter className="mt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate(vehicle.id)}>
              <Trash2 /> Remove vehicle
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
