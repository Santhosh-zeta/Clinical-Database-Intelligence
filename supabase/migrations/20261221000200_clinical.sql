-- IntelliCare — clinical, operational and billing tables.

create type public.gender as enum ('male', 'female', 'other');
create type public.ward_type as enum ('general', 'icu', 'surgical', 'paediatric', 'maternity', 'emergency', 'oncology', 'cardiac');
create type public.bed_status as enum ('available', 'occupied', 'cleaning', 'maintenance');
create type public.admission_status as enum ('active', 'discharged', 'transferred', 'deceased');
create type public.consciousness as enum ('alert', 'voice', 'pain', 'unresponsive', 'new_confusion');
create type public.ews_category as enum ('low', 'medium', 'high', 'urgent');
create type public.alert_severity as enum ('low', 'medium', 'high', 'critical');
create type public.alert_status as enum ('active', 'acknowledged', 'escalated', 'resolved');
create type public.alert_type as enum ('EWS', 'THRESHOLD', 'TREND', 'MANUAL');

create sequence public.patient_mrn_seq start 100001;
create sequence public.invoice_number_seq start 1001;

-- ---------------------------------------------------------------------------
-- Facility: wards & beds
-- ---------------------------------------------------------------------------
create table public.wards (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null,
  ward_type       public.ward_type not null default 'general',
  department_id   uuid references public.departments(id) on delete set null,
  floor           text,
  price_per_day   numeric(12,2) not null default 1500 check (price_per_day >= 0),
  created_at      timestamptz not null default now(),
  unique (organization_id, name)
);

create table public.beds (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  ward_id         uuid not null references public.wards(id) on delete cascade,
  label           text not null,
  is_icu          boolean not null default false,
  status          public.bed_status not null default 'available',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (ward_id, label)
);
create index beds_org_status_idx on public.beds (organization_id, status);
create trigger beds_updated_at before update on public.beds
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Patients & admissions
-- ---------------------------------------------------------------------------
create table public.patients (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations(id) on delete cascade,
  mrn                text not null default ('IC' || nextval('public.patient_mrn_seq')::text) unique,
  full_name          text not null check (char_length(full_name) between 1 and 150),
  date_of_birth      date not null check (date_of_birth <= current_date),
  gender             public.gender not null,
  blood_group        text check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  phone              text,
  email              text,
  emergency_contact  text,
  address            text,
  allergies          text,
  chronic_conditions text,
  user_id            uuid references public.profiles(id) on delete set null, -- patient-portal login
  created_by         uuid references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index patients_org_name_idx on public.patients (organization_id, full_name);
create index patients_user_idx on public.patients (user_id) where user_id is not null;
create trigger patients_updated_at before update on public.patients
  for each row execute function public.set_updated_at();

alter table public.invitations
  add constraint invitations_patient_fk foreign key (patient_id) references public.patients(id) on delete cascade;

create table public.admissions (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations(id) on delete cascade,
  patient_id          uuid not null references public.patients(id) on delete restrict,
  attending_id        uuid references public.profiles(id) on delete set null,
  ward_id             uuid references public.wards(id) on delete set null,
  bed_id              uuid references public.beds(id) on delete set null,
  status              public.admission_status not null default 'active',
  reason              text,
  diagnosis           text,
  notes               text,
  discharge_summary   text,
  admitted_at         timestamptz not null default now(),
  discharged_at       timestamptz,
  -- denormalised latest state for fast boards (maintained by the vitals pipeline)
  latest_ews_score    smallint,
  latest_ews_category public.ews_category,
  last_vitals_at      timestamptz,
  created_by          uuid references public.profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (discharged_at is null or discharged_at >= admitted_at)
);
create index admissions_org_status_idx on public.admissions (organization_id, status);
create index admissions_patient_idx on public.admissions (patient_id, admitted_at desc);
-- A patient can only have one active admission, and a bed only one active occupant.
create unique index admissions_one_active_per_patient on public.admissions (patient_id) where status = 'active';
create unique index admissions_one_active_per_bed on public.admissions (bed_id) where status = 'active' and bed_id is not null;
create trigger admissions_updated_at before update on public.admissions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Vitals, NEWS2 scores, alerts, notifications
-- ---------------------------------------------------------------------------
create table public.vitals (
  id                bigint generated always as identity primary key,
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  admission_id      uuid not null references public.admissions(id) on delete cascade,
  patient_id        uuid not null references public.patients(id) on delete cascade,
  recorded_at       timestamptz not null default now(),
  heart_rate        smallint check (heart_rate between 0 and 300),
  systolic_bp       smallint check (systolic_bp between 0 and 300),
  diastolic_bp      smallint check (diastolic_bp between 0 and 250),
  spo2              numeric(5,2) check (spo2 between 0 and 100),
  temperature       numeric(4,1) check (temperature between 25 and 45),
  respiratory_rate  smallint check (respiratory_rate between 0 and 80),
  blood_glucose     numeric(6,2) check (blood_glucose between 0 and 1000),
  consciousness     public.consciousness not null default 'alert',
  on_oxygen         boolean not null default false,
  source            text not null default 'manual' check (source in ('manual', 'device', 'simulator')),
  recorded_by       uuid references public.profiles(id) on delete set null,
  notes             text
);
create index vitals_admission_time_idx on public.vitals (admission_id, recorded_at desc);
create index vitals_org_time_brin on public.vitals using brin (recorded_at);

create table public.ews_scores (
  id                  bigint generated always as identity primary key,
  organization_id     uuid not null references public.organizations(id) on delete cascade,
  admission_id        uuid not null references public.admissions(id) on delete cascade,
  patient_id          uuid not null references public.patients(id) on delete cascade,
  vitals_id           bigint references public.vitals(id) on delete cascade,
  total_score         smallint not null check (total_score between 0 and 23),
  rr_score            smallint not null default 0,
  spo2_score          smallint not null default 0,
  oxygen_score        smallint not null default 0,
  bp_score            smallint not null default 0,
  hr_score            smallint not null default 0,
  consciousness_score smallint not null default 0,
  temp_score          smallint not null default 0,
  category            public.ews_category not null,
  calculated_at       timestamptz not null default now()
);
create index ews_admission_time_idx on public.ews_scores (admission_id, calculated_at desc);

create table public.alerts (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  admission_id      uuid references public.admissions(id) on delete cascade,
  patient_id        uuid references public.patients(id) on delete cascade,
  alert_type        public.alert_type not null,
  severity          public.alert_severity not null default 'medium',
  status            public.alert_status not null default 'active',
  title             text not null,
  message           text not null,
  metadata          jsonb not null default '{}'::jsonb,
  triggered_at      timestamptz not null default now(),
  response_deadline timestamptz,
  acknowledged_by   uuid references public.profiles(id) on delete set null,
  acknowledged_at   timestamptz,
  resolved_by       uuid references public.profiles(id) on delete set null,
  resolved_at       timestamptz,
  resolution_note   text
);
create index alerts_org_status_idx on public.alerts (organization_id, status, triggered_at desc);
create index alerts_admission_idx on public.alerts (admission_id, triggered_at desc);

create table public.notifications (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  type            text not null default 'alert',
  title           text not null,
  body            text,
  link            text,
  is_read         boolean not null default false,
  created_at      timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

-- ---------------------------------------------------------------------------
-- Clinical record
-- ---------------------------------------------------------------------------
create table public.diagnoses (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  admission_id    uuid references public.admissions(id) on delete cascade,
  patient_id      uuid not null references public.patients(id) on delete cascade,
  doctor_id       uuid references public.profiles(id) on delete set null,
  icd10_code      text,
  description     text not null,
  severity        text not null default 'moderate' check (severity in ('mild','moderate','severe','critical')),
  kind            text not null default 'primary' check (kind in ('primary','secondary','differential')),
  created_at      timestamptz not null default now()
);
create index diagnoses_patient_idx on public.diagnoses (patient_id, created_at desc);

create table public.patient_events (
  id              bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  patient_id      uuid not null references public.patients(id) on delete cascade,
  admission_id    uuid references public.admissions(id) on delete cascade,
  event_type      text not null check (event_type in (
                    'admission','discharge','transfer','vitals','alert','ews','prescription',
                    'medication','diagnosis','lab','consult','appointment','note')),
  title           text not null,
  description     text,
  metadata        jsonb not null default '{}'::jsonb,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index patient_events_patient_idx on public.patient_events (patient_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Medications (global catalog rows have organization_id = null)
-- ---------------------------------------------------------------------------
create table public.medications (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  name            text not null,
  generic_name    text,
  category        text,
  form            text,
  unit_price      numeric(12,2) not null default 0 check (unit_price >= 0),
  created_at      timestamptz not null default now()
);
create unique index medications_name_unique on public.medications (coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

create table public.drug_interactions (
  id            uuid primary key default gen_random_uuid(),
  drug_a        uuid not null references public.medications(id) on delete cascade,
  drug_b        uuid not null references public.medications(id) on delete cascade,
  severity      text not null check (severity in ('contraindicated','major','moderate','minor')),
  description   text not null,
  check (drug_a < drug_b),
  unique (drug_a, drug_b)
);

create table public.medication_suggestions (
  id                    uuid primary key default gen_random_uuid(),
  diagnosis_keyword     text not null,
  medication_id         uuid not null references public.medications(id) on delete cascade,
  dose                  text,
  frequency             text,
  route                 text not null default 'oral',
  priority              smallint not null default 1
);
create index medication_suggestions_kw_idx on public.medication_suggestions (lower(diagnosis_keyword));

create table public.prescriptions (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  admission_id    uuid references public.admissions(id) on delete cascade,
  patient_id      uuid not null references public.patients(id) on delete cascade,
  medication_id   uuid not null references public.medications(id) on delete restrict,
  prescribed_by   uuid references public.profiles(id) on delete set null,
  dose            text not null,
  frequency       text not null,
  route           text not null default 'oral' check (route in ('oral','IV','IM','SC','topical','inhaled','sublingual','PR')),
  quantity        numeric(10,2) not null default 1 check (quantity > 0),
  start_date      date not null default current_date,
  end_date        date,
  status          text not null default 'active' check (status in ('active','completed','cancelled','on_hold')),
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index prescriptions_patient_idx on public.prescriptions (patient_id, status);
create trigger prescriptions_updated_at before update on public.prescriptions
  for each row execute function public.set_updated_at();

create table public.medication_administrations (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  prescription_id  uuid not null references public.prescriptions(id) on delete cascade,
  patient_id       uuid not null references public.patients(id) on delete cascade,
  administered_by  uuid references public.profiles(id) on delete set null,
  administered_at  timestamptz not null default now(),
  dose_given       text not null,
  status           text not null default 'given' check (status in ('given','held','refused','missed')),
  notes            text
);
create index mar_prescription_idx on public.medication_administrations (prescription_id, administered_at desc);

-- ---------------------------------------------------------------------------
-- Labs
-- ---------------------------------------------------------------------------
create table public.lab_tests (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  name            text not null,
  category        text,
  unit            text,
  reference_range text,
  price           numeric(12,2) not null default 0 check (price >= 0),
  turnaround_hours smallint not null default 24
);
create unique index lab_tests_name_unique on public.lab_tests (coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

create table public.lab_orders (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  patient_id      uuid not null references public.patients(id) on delete cascade,
  admission_id    uuid references public.admissions(id) on delete set null,
  test_id         uuid not null references public.lab_tests(id) on delete restrict,
  ordered_by      uuid references public.profiles(id) on delete set null,
  priority        text not null default 'routine' check (priority in ('routine','urgent','stat')),
  status          text not null default 'ordered' check (status in ('ordered','collected','in_progress','completed','cancelled')),
  clinical_notes  text,
  ordered_at      timestamptz not null default now(),
  collected_at    timestamptz,
  completed_at    timestamptz
);
create index lab_orders_org_status_idx on public.lab_orders (organization_id, status, ordered_at desc);
create index lab_orders_patient_idx on public.lab_orders (patient_id, ordered_at desc);

create table public.lab_results (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id        uuid not null references public.lab_orders(id) on delete cascade,
  patient_id      uuid not null references public.patients(id) on delete cascade,
  parameter       text not null,
  value           text not null,
  unit            text,
  reference_range text,
  is_abnormal     boolean not null default false,
  recorded_by     uuid references public.profiles(id) on delete set null,
  recorded_at     timestamptz not null default now()
);
create index lab_results_order_idx on public.lab_results (order_id);

-- ---------------------------------------------------------------------------
-- Scheduling, referrals, handovers, fleet
-- ---------------------------------------------------------------------------
create table public.appointments (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  patient_id       uuid not null references public.patients(id) on delete cascade,
  doctor_id        uuid references public.profiles(id) on delete set null,
  scheduled_at     timestamptz not null,
  duration_minutes smallint not null default 20 check (duration_minutes between 5 and 480),
  status           text not null default 'scheduled' check (status in ('scheduled','checked_in','completed','cancelled','no_show')),
  reason           text,
  location         text,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now()
);
create index appointments_org_time_idx on public.appointments (organization_id, scheduled_at);
create index appointments_patient_idx on public.appointments (patient_id, scheduled_at desc);

create table public.consults (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  patient_id       uuid not null references public.patients(id) on delete cascade,
  admission_id     uuid references public.admissions(id) on delete set null,
  requested_by     uuid references public.profiles(id) on delete set null,
  assigned_to      uuid references public.profiles(id) on delete set null,
  specialty        text not null,
  priority         text not null default 'routine' check (priority in ('routine','urgent','emergent')),
  reason           text not null,
  status           text not null default 'pending' check (status in ('pending','accepted','completed','declined')),
  findings         text,
  recommendations  text,
  created_at       timestamptz not null default now(),
  completed_at     timestamptz
);
create index consults_org_status_idx on public.consults (organization_id, status, created_at desc);

create table public.handovers (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  ward_id          uuid references public.wards(id) on delete set null,
  author_id        uuid references public.profiles(id) on delete set null,
  shift            text not null check (shift in ('morning','evening','night')),
  summary          text not null,
  patient_updates  jsonb not null default '[]'::jsonb,
  created_at       timestamptz not null default now()
);
create index handovers_org_time_idx on public.handovers (organization_id, created_at desc);

create table public.ambulances (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  call_sign        text not null,
  vehicle_type     text not null default 'BLS' check (vehicle_type in ('BLS','ALS','neonatal','patient_transport')),
  status           text not null default 'available' check (status in ('available','dispatched','en_route','at_hospital','offline')),
  crew             text,
  patient_name     text,
  destination      text,
  eta_minutes      smallint check (eta_minutes between 0 and 600),
  lat              numeric(9,6),
  lng              numeric(9,6),
  updated_at       timestamptz not null default now(),
  unique (organization_id, call_sign)
);
create trigger ambulances_updated_at before update on public.ambulances
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Billing
-- ---------------------------------------------------------------------------
create table public.invoices (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  patient_id       uuid not null references public.patients(id) on delete cascade,
  admission_id     uuid references public.admissions(id) on delete set null,
  number           text not null default ('INV-' || nextval('public.invoice_number_seq')::text) unique,
  status           text not null default 'draft' check (status in ('draft','issued','paid','void')),
  currency         text not null default 'INR',
  subtotal         numeric(12,2) not null default 0,
  discount         numeric(12,2) not null default 0 check (discount >= 0),
  tax              numeric(12,2) not null default 0,
  total            numeric(12,2) not null default 0,
  notes            text,
  issued_at        timestamptz,
  due_at           timestamptz,
  paid_at          timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index invoices_one_per_admission on public.invoices (admission_id) where admission_id is not null and status <> 'void';
create index invoices_org_status_idx on public.invoices (organization_id, status, created_at desc);
create trigger invoices_updated_at before update on public.invoices
  for each row execute function public.set_updated_at();

create table public.invoice_items (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  invoice_id       uuid not null references public.invoices(id) on delete cascade,
  item_type        text not null check (item_type in ('room','medication','lab','consult','procedure','other')),
  description      text not null,
  quantity         numeric(10,2) not null default 1 check (quantity > 0),
  unit_price       numeric(12,2) not null check (unit_price >= 0),
  total            numeric(12,2) generated always as (round(quantity * unit_price, 2)) stored,
  created_at       timestamptz not null default now()
);
create index invoice_items_invoice_idx on public.invoice_items (invoice_id);

-- ---------------------------------------------------------------------------
-- Audit trail (append-only, written by triggers)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id               bigint generated always as identity primary key,
  organization_id  uuid references public.organizations(id) on delete cascade,
  table_name       text not null,
  record_id        text,
  action           text not null check (action in ('INSERT','UPDATE','DELETE')),
  old_data         jsonb,
  new_data         jsonb,
  actor_id         uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now()
);
create index audit_logs_org_time_idx on public.audit_logs (organization_id, created_at desc);
