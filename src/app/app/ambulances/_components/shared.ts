import type { Row } from '@/lib/types';

export type Ambulance = Row<'ambulances'>;
export type AmbulanceStatus = 'available' | 'dispatched' | 'en_route' | 'at_hospital' | 'offline';
export type VehicleType = 'BLS' | 'ALS' | 'neonatal' | 'patient_transport';

export const STATUSES: { value: AmbulanceStatus; label: string; color: string; dot: string }[] = [
  { value: 'available', label: 'Available', color: 'var(--success)', dot: 'bg-success' },
  { value: 'dispatched', label: 'Dispatched', color: 'var(--warning)', dot: 'bg-warning' },
  { value: 'en_route', label: 'En route to hospital', color: 'var(--danger)', dot: 'bg-danger' },
  { value: 'at_hospital', label: 'At hospital', color: 'var(--info)', dot: 'bg-info' },
  { value: 'offline', label: 'Offline', color: 'var(--muted-foreground)', dot: 'bg-muted-foreground' },
];

export const STATUS_META = Object.fromEntries(STATUSES.map((s) => [s.value, s])) as Record<AmbulanceStatus, (typeof STATUSES)[number]>;

export const VEHICLE_TYPES: { value: VehicleType; label: string }[] = [
  { value: 'BLS', label: 'BLS — basic life support' },
  { value: 'ALS', label: 'ALS — advanced life support' },
  { value: 'neonatal', label: 'Neonatal' },
  { value: 'patient_transport', label: 'Patient transport' },
];

export function vehicleTypeShort(t: string) {
  return t === 'patient_transport' ? 'Transport' : t === 'neonatal' ? 'Neonatal' : t;
}

export function statusOf(a: Pick<Ambulance, 'status'>): AmbulanceStatus {
  return (STATUS_META[a.status as AmbulanceStatus] ? a.status : 'offline') as AmbulanceStatus;
}

/** Statuses where the crew is not carrying a job, so job details are cleared. */
export const IDLE_STATUSES: AmbulanceStatus[] = ['available', 'offline'];
