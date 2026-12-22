import type { AppRole } from './types';

// Mirrors the RLS policies so the UI only offers actions the database will accept.
const is = (role: AppRole | undefined, ...roles: AppRole[]) => !!role && roles.includes(role);

export function permissionsFor(role?: AppRole) {
  return {
    isStaff: !!role && role !== 'patient',
    isAdmin: is(role, 'admin'),
    clinical: is(role, 'admin', 'doctor', 'nurse', 'head_nurse'),
    registerPatients: is(role, 'admin', 'doctor', 'nurse', 'head_nurse', 'receptionist'),
    admit: is(role, 'admin', 'doctor', 'nurse', 'head_nurse', 'receptionist'),
    discharge: is(role, 'admin', 'doctor', 'head_nurse'),
    prescribe: is(role, 'admin', 'doctor'),
    updatePrescriptions: is(role, 'admin', 'doctor', 'head_nurse'),
    diagnose: is(role, 'admin', 'doctor'),
    recordVitals: is(role, 'admin', 'doctor', 'nurse', 'head_nurse'),
    orderLabs: is(role, 'admin', 'doctor', 'nurse', 'head_nurse'),
    enterResults: is(role, 'admin', 'doctor', 'lab_tech'),
    updateLabOrders: is(role, 'admin', 'doctor', 'nurse', 'head_nurse', 'lab_tech'),
    book: is(role, 'admin', 'doctor', 'nurse', 'head_nurse', 'receptionist'),
    billing: is(role, 'admin', 'receptionist'),
    viewBilling: is(role, 'admin', 'doctor', 'head_nurse', 'receptionist'),
    manageFacility: is(role, 'admin'),
    manageTeam: is(role, 'admin'),
    viewAudit: is(role, 'admin'),
    manageSettings: is(role, 'admin'),
  };
}
export type Permissions = ReturnType<typeof permissionsFor>;
