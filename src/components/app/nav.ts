import {
  Activity, AlertTriangle, Ambulance, BedDouble, CalendarDays, ClipboardList, FlaskConical, LayoutDashboard,
  MonitorDot, Receipt, ScrollText, Settings, Stethoscope, Users, UsersRound, Pill, ArrowRightLeft,
  type LucideIcon,
} from 'lucide-react';
import type { Permissions } from '@/lib/permissions';

export type NavItem = { href: string; label: string; icon: LucideIcon; show?: (can: Permissions) => boolean; badge?: 'alerts' };
export type NavSection = { label?: string; items: NavItem[] };

export const NAV: NavSection[] = [
  { items: [{ href: '/app', label: 'Overview', icon: LayoutDashboard }] },
  {
    label: 'Clinical',
    items: [
      { href: '/app/patients', label: 'Patients', icon: UsersRound },
      { href: '/app/admissions', label: 'Census', icon: ArrowRightLeft },
      { href: '/app/monitor', label: 'Live monitor', icon: MonitorDot },
      { href: '/app/alerts', label: 'Alerts', icon: AlertTriangle, badge: 'alerts' },
    ],
  },
  {
    label: 'Care',
    items: [
      { href: '/app/medications', label: 'Medication rounds', icon: Pill },
      { href: '/app/labs', label: 'Labs', icon: FlaskConical },
      { href: '/app/consults', label: 'Consults', icon: Stethoscope },
      { href: '/app/handovers', label: 'Shift handover', icon: ClipboardList },
    ],
  },
  {
    label: 'Operations',
    items: [
      { href: '/app/appointments', label: 'Appointments', icon: CalendarDays },
      { href: '/app/beds', label: 'Beds & wards', icon: BedDouble },
      { href: '/app/ambulances', label: 'Ambulances', icon: Ambulance },
      { href: '/app/billing', label: 'Billing', icon: Receipt, show: (c) => c.viewBilling },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { href: '/app/team', label: 'Team', icon: Users },
      { href: '/app/audit', label: 'Audit log', icon: ScrollText, show: (c) => c.viewAudit },
      { href: '/app/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const Pulse = Activity;
