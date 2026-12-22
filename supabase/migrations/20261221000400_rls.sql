-- IntelliCare — row level security. Every table is deny-by-default; access is granted per role.

create trigger invoices_tenant before insert or update of patient_id, admission_id, organization_id on public.invoices
  for each row execute function public.inherit_from_parent();

-- A signed-in patient may read their own chart.
create or replace function public.is_my_patient(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.patients p where p.id = pid and p.user_id = (select auth.uid()));
$$;

-- Never leave an organization without an active admin.
create or replace function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'admin' and old.is_active
     and (tg_op = 'DELETE' or new.role <> 'admin' or not new.is_active)
     and not exists (select 1 from public.memberships m
                      where m.organization_id = old.organization_id and m.role = 'admin' and m.is_active and m.id <> old.id) then
    raise exception 'An organization needs at least one active admin' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger memberships_protect_last_admin before update or delete on public.memberships
  for each row execute function public.protect_last_admin();

-- ---------------------------------------------------------------------------
-- Privileges: nothing for anon; authenticated goes through RLS.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
-- internal-only helpers
revoke execute on function public.log_patient_event(uuid, uuid, uuid, text, text, text, jsonb) from authenticated;
revoke execute on function public.handle_new_user() from authenticated;

-- audit rows and computed scores are never written by clients
revoke insert, update, delete on public.audit_logs, public.ews_scores from authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'organizations','organization_settings','profiles','departments','memberships','invitations',
    'wards','beds','patients','admissions','vitals','ews_scores','alerts','notifications','diagnoses',
    'patient_events','medications','drug_interactions','medication_suggestions','prescriptions',
    'medication_administrations','lab_tests','lab_orders','lab_results','appointments','consults',
    'handovers','ambulances','invoices','invoice_items','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Organizations ---------------------------------------------------------------
create policy "members read their organization" on public.organizations
  for select to authenticated using (public.is_org_member(id));
create policy "admins update their organization" on public.organizations
  for update to authenticated using (public.is_org_admin(id)) with check (public.is_org_admin(id));

create policy "members read settings" on public.organization_settings
  for select to authenticated using (public.is_org_member(organization_id));
create policy "admins update settings" on public.organization_settings
  for update to authenticated using (public.is_org_admin(organization_id)) with check (public.is_org_admin(organization_id));

-- Profiles ----------------------------------------------------------------------
create policy "read own or colleague profiles" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or public.shares_org_with(id));
create policy "update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Departments ---------------------------------------------------------------------
create policy "members read departments" on public.departments
  for select to authenticated using (public.is_org_member(organization_id));
create policy "admins manage departments" on public.departments
  for all to authenticated using (public.is_org_admin(organization_id)) with check (public.is_org_admin(organization_id));

-- Memberships ---------------------------------------------------------------------
create policy "staff read memberships, users read their own" on public.memberships
  for select to authenticated using (user_id = (select auth.uid()) or public.is_org_staff(organization_id));
create policy "admins add members" on public.memberships
  for insert to authenticated with check (public.is_org_admin(organization_id));
create policy "admins update members" on public.memberships
  for update to authenticated using (public.is_org_admin(organization_id)) with check (public.is_org_admin(organization_id));
create policy "admins remove members" on public.memberships
  for delete to authenticated using (public.is_org_admin(organization_id));

-- Invitations ----------------------------------------------------------------------
create policy "admins manage invitations" on public.invitations
  for all to authenticated using (public.is_org_admin(organization_id)) with check (public.is_org_admin(organization_id));
create policy "staff invite patients to the portal" on public.invitations
  for insert to authenticated with check (role = 'patient' and patient_id is not null and public.is_clinician(organization_id));

-- Facility ---------------------------------------------------------------------------
create policy "members read wards" on public.wards
  for select to authenticated using (public.is_org_member(organization_id));
create policy "admins manage wards" on public.wards
  for all to authenticated using (public.is_org_admin(organization_id)) with check (public.is_org_admin(organization_id));

create policy "staff read beds" on public.beds
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "admins manage beds" on public.beds
  for all to authenticated using (public.is_org_admin(organization_id)) with check (public.is_org_admin(organization_id));
create policy "clinicians update bed status" on public.beds
  for update to authenticated using (public.is_clinician(organization_id)) with check (public.is_clinician(organization_id));

-- Patients ----------------------------------------------------------------------------
create policy "staff read patients, patients read themselves" on public.patients
  for select to authenticated using (public.is_org_staff(organization_id) or user_id = (select auth.uid()));
create policy "front desk and clinicians register patients" on public.patients
  for insert to authenticated with check (
    public.has_org_role(organization_id, array['admin','doctor','nurse','head_nurse','receptionist']::public.app_role[]));
create policy "front desk and clinicians update patients" on public.patients
  for update to authenticated
  using (public.has_org_role(organization_id, array['admin','doctor','nurse','head_nurse','receptionist']::public.app_role[]))
  with check (public.has_org_role(organization_id, array['admin','doctor','nurse','head_nurse','receptionist']::public.app_role[]));
create policy "admins delete patients" on public.patients
  for delete to authenticated using (public.is_org_admin(organization_id));

-- Admissions (created through admit_patient / closed through discharge_patient) -----------
create policy "staff read admissions, patients read their own" on public.admissions
  for select to authenticated using (public.is_org_staff(organization_id) or public.is_my_patient(patient_id));
create policy "clinicians update admission notes" on public.admissions
  for update to authenticated using (public.is_clinician(organization_id)) with check (public.is_clinician(organization_id));

-- Vitals & scores -------------------------------------------------------------------------
create policy "staff read vitals, patients read their own" on public.vitals
  for select to authenticated using (public.is_org_staff(organization_id) or public.is_my_patient(patient_id));
create policy "clinicians record vitals" on public.vitals
  for insert to authenticated with check (public.is_clinician(organization_id));
create policy "admins delete vitals" on public.vitals
  for delete to authenticated using (public.is_org_admin(organization_id));

create policy "staff read ews, patients read their own" on public.ews_scores
  for select to authenticated using (public.is_org_staff(organization_id) or public.is_my_patient(patient_id));

-- Alerts & notifications -----------------------------------------------------------------
create policy "staff read alerts" on public.alerts
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "clinicians raise manual alerts" on public.alerts
  for insert to authenticated with check (public.is_clinician(organization_id) and alert_type = 'MANUAL');
create policy "clinicians update alerts" on public.alerts
  for update to authenticated using (public.is_clinician(organization_id)) with check (public.is_clinician(organization_id));

create policy "users read their notifications" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "users update their notifications" on public.notifications
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "users delete their notifications" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));

-- Clinical record ---------------------------------------------------------------------------
create policy "staff read diagnoses, patients read their own" on public.diagnoses
  for select to authenticated using (public.is_org_staff(organization_id) or public.is_my_patient(patient_id));
create policy "doctors record diagnoses" on public.diagnoses
  for insert to authenticated with check (public.has_org_role(organization_id, array['admin','doctor']::public.app_role[]));
create policy "doctors update diagnoses" on public.diagnoses
  for update to authenticated using (public.has_org_role(organization_id, array['admin','doctor']::public.app_role[]))
  with check (public.has_org_role(organization_id, array['admin','doctor']::public.app_role[]));
create policy "doctors delete diagnoses" on public.diagnoses
  for delete to authenticated using (public.has_org_role(organization_id, array['admin','doctor']::public.app_role[]));

create policy "staff read timeline, patients read their own" on public.patient_events
  for select to authenticated using (public.is_org_staff(organization_id) or public.is_my_patient(patient_id));
create policy "clinicians add notes" on public.patient_events
  for insert to authenticated with check (public.is_clinician(organization_id) and event_type = 'note');

-- Catalogs ------------------------------------------------------------------------------------
create policy "read global and own medications" on public.medications
  for select to authenticated using (organization_id is null or public.is_org_member(organization_id));
create policy "admins manage org medications" on public.medications
  for all to authenticated using (organization_id is not null and public.is_org_admin(organization_id))
  with check (organization_id is not null and public.is_org_admin(organization_id));

create policy "read interactions" on public.drug_interactions for select to authenticated using (true);
create policy "read suggestions" on public.medication_suggestions for select to authenticated using (true);

create policy "read global and own lab tests" on public.lab_tests
  for select to authenticated using (organization_id is null or public.is_org_member(organization_id));
create policy "admins manage org lab tests" on public.lab_tests
  for all to authenticated using (organization_id is not null and public.is_org_admin(organization_id))
  with check (organization_id is not null and public.is_org_admin(organization_id));

-- Medication orders & administration ----------------------------------------------------------
create policy "staff read prescriptions, patients read their own" on public.prescriptions
  for select to authenticated using (public.is_org_staff(organization_id) or public.is_my_patient(patient_id));
create policy "doctors prescribe" on public.prescriptions
  for insert to authenticated with check (public.has_org_role(organization_id, array['admin','doctor']::public.app_role[]));
create policy "senior clinicians update prescriptions" on public.prescriptions
  for update to authenticated using (public.has_org_role(organization_id, array['admin','doctor','head_nurse']::public.app_role[]))
  with check (public.has_org_role(organization_id, array['admin','doctor','head_nurse']::public.app_role[]));

create policy "staff read administrations, patients read their own" on public.medication_administrations
  for select to authenticated using (public.is_org_staff(organization_id) or public.is_my_patient(patient_id));
create policy "clinicians record administrations" on public.medication_administrations
  for insert to authenticated with check (public.is_clinician(organization_id));

-- Labs -----------------------------------------------------------------------------------------
create policy "staff read lab orders, patients read their own" on public.lab_orders
  for select to authenticated using (public.is_org_staff(organization_id) or public.is_my_patient(patient_id));
create policy "clinicians order labs" on public.lab_orders
  for insert to authenticated with check (public.is_clinician(organization_id));
create policy "clinicians and lab update orders" on public.lab_orders
  for update to authenticated using (public.has_org_role(organization_id, array['admin','doctor','nurse','head_nurse','lab_tech']::public.app_role[]))
  with check (public.has_org_role(organization_id, array['admin','doctor','nurse','head_nurse','lab_tech']::public.app_role[]));

create policy "staff read lab results, patients read their own" on public.lab_results
  for select to authenticated using (public.is_org_staff(organization_id) or public.is_my_patient(patient_id));
create policy "lab and clinicians enter results" on public.lab_results
  for insert to authenticated with check (public.has_org_role(organization_id, array['admin','doctor','lab_tech']::public.app_role[]));
create policy "lab corrects results" on public.lab_results
  for update to authenticated using (public.has_org_role(organization_id, array['admin','lab_tech']::public.app_role[]))
  with check (public.has_org_role(organization_id, array['admin','lab_tech']::public.app_role[]));

-- Scheduling ------------------------------------------------------------------------------------
create policy "staff read appointments, patients read their own" on public.appointments
  for select to authenticated using (public.is_org_staff(organization_id) or public.is_my_patient(patient_id));
create policy "front desk and clinicians book" on public.appointments
  for insert to authenticated with check (public.has_org_role(organization_id, array['admin','doctor','nurse','head_nurse','receptionist']::public.app_role[]));
create policy "front desk and clinicians update bookings" on public.appointments
  for update to authenticated using (public.has_org_role(organization_id, array['admin','doctor','nurse','head_nurse','receptionist']::public.app_role[]))
  with check (public.has_org_role(organization_id, array['admin','doctor','nurse','head_nurse','receptionist']::public.app_role[]));
create policy "front desk deletes bookings" on public.appointments
  for delete to authenticated using (public.has_org_role(organization_id, array['admin','receptionist']::public.app_role[]));

-- Consults & handovers ----------------------------------------------------------------------------
create policy "staff read consults" on public.consults
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "clinicians request consults" on public.consults
  for insert to authenticated with check (public.is_clinician(organization_id));
create policy "clinicians update consults" on public.consults
  for update to authenticated using (public.is_clinician(organization_id)) with check (public.is_clinician(organization_id));

create policy "staff read handovers" on public.handovers
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "clinicians write handovers" on public.handovers
  for insert to authenticated with check (public.is_clinician(organization_id));
create policy "authors and admins delete handovers" on public.handovers
  for delete to authenticated using (author_id = (select auth.uid()) or public.is_org_admin(organization_id));

-- Fleet ------------------------------------------------------------------------------------------
create policy "staff read ambulances" on public.ambulances
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "admins add ambulances" on public.ambulances
  for insert to authenticated with check (public.is_org_admin(organization_id));
create policy "staff update ambulances" on public.ambulances
  for update to authenticated using (public.is_org_staff(organization_id)) with check (public.is_org_staff(organization_id));
create policy "admins remove ambulances" on public.ambulances
  for delete to authenticated using (public.is_org_admin(organization_id));

-- Billing ----------------------------------------------------------------------------------------
create policy "billing staff read invoices, patients read their issued bills" on public.invoices
  for select to authenticated using (
    public.has_org_role(organization_id, array['admin','doctor','head_nurse','receptionist']::public.app_role[])
    or (public.is_my_patient(patient_id) and status in ('issued','paid')));
create policy "billing staff create invoices" on public.invoices
  for insert to authenticated with check (public.has_org_role(organization_id, array['admin','receptionist']::public.app_role[]));
create policy "billing staff update invoices" on public.invoices
  for update to authenticated using (public.has_org_role(organization_id, array['admin','receptionist']::public.app_role[]))
  with check (public.has_org_role(organization_id, array['admin','receptionist']::public.app_role[]));

create policy "billing staff read items, patients read items of their bills" on public.invoice_items
  for select to authenticated using (
    public.has_org_role(organization_id, array['admin','doctor','head_nurse','receptionist']::public.app_role[])
    or exists (select 1 from public.invoices i where i.id = invoice_id and public.is_my_patient(i.patient_id) and i.status in ('issued','paid')));
create policy "billing staff manage draft items" on public.invoice_items
  for all to authenticated
  using (public.has_org_role(organization_id, array['admin','receptionist']::public.app_role[])
         and exists (select 1 from public.invoices i where i.id = invoice_id and i.status = 'draft'))
  with check (public.has_org_role(organization_id, array['admin','receptionist']::public.app_role[])
         and exists (select 1 from public.invoices i where i.id = invoice_id and i.status = 'draft'));

-- Audit ------------------------------------------------------------------------------------------
create policy "admins read audit logs" on public.audit_logs
  for select to authenticated using (public.is_org_admin(organization_id));

-- ---------------------------------------------------------------------------
-- Realtime (postgres_changes honours the policies above)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.alerts, public.vitals, public.notifications, public.admissions, public.beds, public.ambulances, public.lab_orders;
  end if;
end $$;

-- Patients may see the bed label of their own stay (portal admission card).
create policy "patients read the bed of their stay" on public.beds
  for select to authenticated using (
    exists (select 1 from public.admissions a where a.bed_id = beds.id and a.status = 'active' and public.is_my_patient(a.patient_id)));
