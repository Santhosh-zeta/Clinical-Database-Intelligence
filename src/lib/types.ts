import type { Database } from './supabase/database.types';

type Tables = Database['intellicare']['Tables'];
export type Row<T extends keyof Tables> = Tables[T]['Row'];
export type Insert<T extends keyof Tables> = Tables[T]['Insert'];
export type Enum<T extends keyof Database['intellicare']['Enums']> = Database['intellicare']['Enums'][T];

export type AppRole = Enum<'app_role'>;
export type EwsCategory = Enum<'ews_category'>;
export type AlertSeverity = Enum<'alert_severity'>;
export type AlertStatus = Enum<'alert_status'>;

export type Organization = Row<'organizations'>;
export type Membership = Row<'memberships'> & { organizations: Organization | null };
export type Profile = Row<'profiles'>;
export type Patient = Row<'patients'>;
export type Admission = Row<'admissions'>;
export type Vitals = Row<'vitals'>;
export type Alert = Row<'alerts'>;

export type DashboardStats = {
  active_admissions: number;
  total_patients: number;
  beds_total: number;
  beds_occupied: number;
  icu_total: number;
  icu_occupied: number;
  alerts_open: number;
  alerts_critical: number;
  high_risk_patients: number;
  appointments_today: number;
  labs_pending: number;
  consults_pending: number;
  avg_length_of_stay_days: number | null;
  mean_ack_minutes: number | null;
  revenue_30d: number;
  outstanding: number;
  ews_distribution: Record<string, number>;
  admissions_trend: { day: string; admitted: number; discharged: number }[];
  ward_occupancy: { ward: string; type: string; total: number; occupied: number }[];
};

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: 'Admin',
  doctor: 'Doctor',
  nurse: 'Nurse',
  head_nurse: 'Head nurse',
  lab_tech: 'Lab technician',
  receptionist: 'Front desk',
  patient: 'Patient',
};
