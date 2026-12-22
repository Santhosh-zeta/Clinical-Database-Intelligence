-- IntelliCare — server-side clinical logic that used to live in the Node.js API.
-- NEWS2 scoring, threshold + trend alerting, notifications, timeline events, audit,
-- and transactional RPCs (admit / discharge / transfer / invoice).

-- ---------------------------------------------------------------------------
-- NEWS2 (Royal College of Physicians, scale 1)
-- ---------------------------------------------------------------------------
create or replace function intellicare.news2_components(
  rr smallint, spo2 numeric, on_oxygen boolean, sbp smallint, hr smallint,
  consciousness intellicare.consciousness, temp numeric
)
returns table (rr_score int, spo2_score int, oxygen_score int, bp_score int, hr_score int, consciousness_score int, temp_score int)
language sql
immutable
set search_path = ''
as $$
  select
    case when rr is null then 0
         when rr <= 8 then 3 when rr <= 11 then 1 when rr <= 20 then 0 when rr <= 24 then 2 else 3 end,
    case when spo2 is null then 0
         when spo2 <= 91 then 3 when spo2 <= 93 then 2 when spo2 <= 95 then 1 else 0 end,
    case when on_oxygen then 2 else 0 end,
    case when sbp is null then 0
         when sbp <= 90 then 3 when sbp <= 100 then 2 when sbp <= 110 then 1 when sbp <= 219 then 0 else 3 end,
    case when hr is null then 0
         when hr <= 40 then 3 when hr <= 50 then 1 when hr <= 90 then 0 when hr <= 110 then 1 when hr <= 130 then 2 else 3 end,
    case when consciousness is null or consciousness = 'alert' then 0 else 3 end,
    case when temp is null then 0
         when temp <= 35.0 then 3 when temp <= 36.0 then 1 when temp <= 38.0 then 0 when temp <= 39.0 then 1 else 2 end;
$$;

-- ---------------------------------------------------------------------------
-- Timeline helper
-- ---------------------------------------------------------------------------
create or replace function intellicare.log_patient_event(
  p_org uuid, p_patient uuid, p_admission uuid, p_type text, p_title text,
  p_description text default null, p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into intellicare.patient_events (organization_id, patient_id, admission_id, event_type, title, description, metadata, created_by)
  values (p_org, p_patient, p_admission, p_type, p_title, p_description, coalesce(p_metadata, '{}'::jsonb), auth.uid());
$$;
revoke execute on function intellicare.log_patient_event(uuid, uuid, uuid, text, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Vitals: keep org/patient consistent with the admission (never trust the client)
-- ---------------------------------------------------------------------------
create or replace function intellicare.vitals_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  adm record;
begin
  select a.organization_id, a.patient_id, a.status into adm
  from intellicare.admissions a where a.id = new.admission_id;
  if not found then
    raise exception 'Admission % not found', new.admission_id using errcode = 'P0002';
  end if;
  if adm.status <> 'active' then
    raise exception 'Vitals can only be recorded for an active admission' using errcode = 'P0001';
  end if;
  new.organization_id := adm.organization_id;
  new.patient_id := adm.patient_id;
  if new.recorded_by is null then new.recorded_by := auth.uid(); end if;
  return new;
end;
$$;
create trigger vitals_before_insert before insert on intellicare.vitals
  for each row execute function intellicare.vitals_before_insert();

-- ---------------------------------------------------------------------------
-- Vitals pipeline: NEWS2 score -> EWS alert, hard-limit alert, OLS trend alert
-- ---------------------------------------------------------------------------
create or replace function intellicare.vitals_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s          intellicare.organization_settings%rowtype;
  c          record;
  total      int;
  cat        intellicare.ews_category;
  breaches   text[] := '{}';
  trend_msgs text[] := '{}';
  t          record;
  sev        intellicare.alert_severity;
  deadline   timestamptz;
begin
  select * into s from intellicare.organization_settings where organization_id = new.organization_id;
  if not found then
    insert into intellicare.organization_settings (organization_id) values (new.organization_id) returning * into s;
  end if;
  deadline := new.recorded_at + make_interval(mins => s.response_window_minutes);

  -- 1. NEWS2 -------------------------------------------------------------
  select * into c from intellicare.news2_components(
    new.respiratory_rate, new.spo2, new.on_oxygen, new.systolic_bp, new.heart_rate, new.consciousness, new.temperature);
  total := c.rr_score + c.spo2_score + c.oxygen_score + c.bp_score + c.hr_score + c.consciousness_score + c.temp_score;

  cat := case
    when total >= s.ews_urgent_threshold then 'urgent'
    when total >= s.ews_high_threshold then 'high'
    when total >= 3 or greatest(c.rr_score, c.spo2_score, c.bp_score, c.hr_score, c.consciousness_score, c.temp_score) = 3 then 'medium'
    else 'low' end;

  insert into intellicare.ews_scores (organization_id, admission_id, patient_id, vitals_id, total_score,
    rr_score, spo2_score, oxygen_score, bp_score, hr_score, consciousness_score, temp_score, category, calculated_at)
  values (new.organization_id, new.admission_id, new.patient_id, new.id, total,
    c.rr_score, c.spo2_score, c.oxygen_score, c.bp_score, c.hr_score, c.consciousness_score, c.temp_score, cat, new.recorded_at);

  update intellicare.admissions
     set latest_ews_score = total, latest_ews_category = cat, last_vitals_at = new.recorded_at
   where id = new.admission_id and (last_vitals_at is null or last_vitals_at <= new.recorded_at);

  if cat in ('high', 'urgent') and not exists (
      select 1 from intellicare.alerts
       where admission_id = new.admission_id and alert_type = 'EWS' and status in ('active','acknowledged','escalated')
         and triggered_at > new.recorded_at - make_interval(mins => s.alert_cooldown_minutes)) then
    sev := case when cat = 'urgent' then 'critical' else 'high' end;
    insert into intellicare.alerts (organization_id, admission_id, patient_id, alert_type, severity, title, message, metadata, triggered_at, response_deadline)
    values (new.organization_id, new.admission_id, new.patient_id, 'EWS', sev,
      'NEWS2 ' || total || ' (' || cat || ')',
      case when cat = 'urgent' then 'Emergency response threshold reached. Review by a critical care team now.'
           else 'Urgent ward-based response: clinician review required.' end,
      jsonb_build_object('score', total, 'category', cat, 'vitals_id', new.id,
        'components', jsonb_build_object('rr', c.rr_score, 'spo2', c.spo2_score, 'oxygen', c.oxygen_score, 'bp', c.bp_score,
          'hr', c.hr_score, 'consciousness', c.consciousness_score, 'temp', c.temp_score)),
      new.recorded_at, deadline);
  end if;

  -- 2. Hard limits ----------------------------------------------------------
  if new.heart_rate is not null and new.heart_rate < s.hr_min then breaches := breaches || ('Heart rate ' || new.heart_rate || ' bpm (min ' || s.hr_min || ')'); end if;
  if new.heart_rate is not null and new.heart_rate > s.hr_max then breaches := breaches || ('Heart rate ' || new.heart_rate || ' bpm (max ' || s.hr_max || ')'); end if;
  if new.systolic_bp is not null and new.systolic_bp < s.sbp_min then breaches := breaches || ('Systolic BP ' || new.systolic_bp || ' mmHg (min ' || s.sbp_min || ')'); end if;
  if new.systolic_bp is not null and new.systolic_bp > s.sbp_max then breaches := breaches || ('Systolic BP ' || new.systolic_bp || ' mmHg (max ' || s.sbp_max || ')'); end if;
  if new.spo2 is not null and new.spo2 < s.spo2_min then breaches := breaches || ('SpO2 ' || new.spo2 || '% (min ' || s.spo2_min || ')'); end if;
  if new.temperature is not null and new.temperature < s.temp_min then breaches := breaches || ('Temperature ' || new.temperature || ' C (min ' || s.temp_min || ')'); end if;
  if new.temperature is not null and new.temperature > s.temp_max then breaches := breaches || ('Temperature ' || new.temperature || ' C (max ' || s.temp_max || ')'); end if;
  if new.respiratory_rate is not null and new.respiratory_rate < s.rr_min then breaches := breaches || ('Resp. rate ' || new.respiratory_rate || '/min (min ' || s.rr_min || ')'); end if;
  if new.respiratory_rate is not null and new.respiratory_rate > s.rr_max then breaches := breaches || ('Resp. rate ' || new.respiratory_rate || '/min (max ' || s.rr_max || ')'); end if;

  if array_length(breaches, 1) > 0 and not exists (
      select 1 from intellicare.alerts
       where admission_id = new.admission_id and alert_type = 'THRESHOLD' and status in ('active','acknowledged','escalated')
         and triggered_at > new.recorded_at - make_interval(mins => s.alert_cooldown_minutes)) then
    insert into intellicare.alerts (organization_id, admission_id, patient_id, alert_type, severity, title, message, metadata, triggered_at, response_deadline)
    values (new.organization_id, new.admission_id, new.patient_id, 'THRESHOLD',
      (case when array_length(breaches, 1) >= 2 then 'critical' else 'high' end)::intellicare.alert_severity,
      'Vital sign outside safe limits', array_to_string(breaches, '; '),
      jsonb_build_object('breaches', to_jsonb(breaches), 'vitals_id', new.id), new.recorded_at, deadline);
  end if;

  -- 3. Trend (ordinary least squares over the last 10 readings) -------------
  for t in
    with recent as (
      select heart_rate, systolic_bp, spo2, temperature, respiratory_rate,
             row_number() over (order by recorded_at) as x
      from (select * from intellicare.vitals where admission_id = new.admission_id order by recorded_at desc limit 10) r
    ), stats as (
      select count(*) as n,
        regr_slope(heart_rate, x) hr_s, regr_r2(heart_rate, x) hr_r2,
        regr_slope(systolic_bp, x) bp_s, regr_r2(systolic_bp, x) bp_r2,
        regr_slope(spo2, x) sp_s, regr_r2(spo2, x) sp_r2,
        regr_slope(temperature, x) te_s, regr_r2(temperature, x) te_r2,
        regr_slope(respiratory_rate, x) rr_s, regr_r2(respiratory_rate, x) rr_r2
      from recent
    )
    select * from stats where n >= 5
  loop
    if t.hr_s >= 3 and t.hr_r2 >= 0.4 then trend_msgs := trend_msgs || format('Heart rate rising %s bpm/reading', round(t.hr_s::numeric, 1)); end if;
    if t.bp_s <= -3 and t.bp_r2 >= 0.4 then trend_msgs := trend_msgs || format('Systolic BP falling %s mmHg/reading', round(abs(t.bp_s)::numeric, 1)); end if;
    if t.sp_s <= -0.5 and t.sp_r2 >= 0.4 then trend_msgs := trend_msgs || format('SpO2 falling %s%%/reading', round(abs(t.sp_s)::numeric, 1)); end if;
    if t.te_s >= 0.15 and t.te_r2 >= 0.4 then trend_msgs := trend_msgs || format('Temperature rising %s C/reading', round(t.te_s::numeric, 2)); end if;
    if t.rr_s >= 1.5 and t.rr_r2 >= 0.4 then trend_msgs := trend_msgs || format('Resp. rate rising %s/reading', round(t.rr_s::numeric, 1)); end if;
  end loop;

  if array_length(trend_msgs, 1) > 0 and not exists (
      select 1 from intellicare.alerts
       where admission_id = new.admission_id and alert_type = 'TREND' and status in ('active','acknowledged','escalated')
         and triggered_at > new.recorded_at - interval '30 minutes') then
    insert into intellicare.alerts (organization_id, admission_id, patient_id, alert_type, severity, title, message, metadata, triggered_at, response_deadline)
    values (new.organization_id, new.admission_id, new.patient_id, 'TREND', 'medium',
      'Deteriorating trend detected', array_to_string(trend_msgs, '; '),
      jsonb_build_object('signals', to_jsonb(trend_msgs)), new.recorded_at, deadline);
  end if;

  return null;
end;
$$;
create trigger vitals_after_insert after insert on intellicare.vitals
  for each row execute function intellicare.vitals_after_insert();

-- ---------------------------------------------------------------------------
-- Alerts -> notifications + timeline
-- ---------------------------------------------------------------------------
create or replace function intellicare.alerts_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pname text;
begin
  select full_name into pname from intellicare.patients where id = new.patient_id;

  insert into intellicare.notifications (organization_id, user_id, type, title, body, link)
  select distinct new.organization_id, u.user_id, 'alert',
         coalesce(pname, 'Patient') || ': ' || new.title, new.message,
         '/app/alerts?focus=' || new.id
  from (
    select a.attending_id as user_id from intellicare.admissions a where a.id = new.admission_id and a.attending_id is not null
    union
    select m.user_id from intellicare.memberships m
     where m.organization_id = new.organization_id and m.is_active
       and (m.role in ('admin', 'head_nurse') or (new.severity = 'critical' and m.role = 'doctor'))
  ) u;

  if new.patient_id is not null then
    perform intellicare.log_patient_event(new.organization_id, new.patient_id, new.admission_id, 'alert', new.title, new.message,
      jsonb_build_object('alert_id', new.id, 'severity', new.severity, 'type', new.alert_type));
  end if;
  return null;
end;
$$;
create trigger alerts_after_insert after insert on intellicare.alerts
  for each row execute function intellicare.alerts_after_insert();

-- ---------------------------------------------------------------------------
-- Timeline triggers for clinical records
-- ---------------------------------------------------------------------------
create or replace function intellicare.timeline_from_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  med text;
  test text;
begin
  if tg_table_name = 'prescriptions' then
    select name into med from intellicare.medications where id = new.medication_id;
    if tg_op = 'INSERT' then
      perform intellicare.log_patient_event(new.organization_id, new.patient_id, new.admission_id, 'prescription',
        'Prescribed ' || coalesce(med, 'medication'), new.dose || ' ' || new.frequency || ' ' || new.route, jsonb_build_object('prescription_id', new.id));
    elsif new.status is distinct from old.status then
      perform intellicare.log_patient_event(new.organization_id, new.patient_id, new.admission_id, 'prescription',
        coalesce(med, 'Medication') || ' ' || replace(new.status, '_', ' '), null, jsonb_build_object('prescription_id', new.id));
    end if;
  elsif tg_table_name = 'diagnoses' then
    perform intellicare.log_patient_event(new.organization_id, new.patient_id, new.admission_id, 'diagnosis',
      'Diagnosis: ' || new.description, nullif(concat_ws(' · ', new.icd10_code, new.severity, new.kind), ''), jsonb_build_object('diagnosis_id', new.id));
  elsif tg_table_name = 'lab_orders' then
    select name into test from intellicare.lab_tests where id = new.test_id;
    if tg_op = 'INSERT' then
      perform intellicare.log_patient_event(new.organization_id, new.patient_id, new.admission_id, 'lab',
        'Lab ordered: ' || coalesce(test, 'test'), new.priority, jsonb_build_object('lab_order_id', new.id));
    elsif new.status = 'completed' and old.status <> 'completed' then
      perform intellicare.log_patient_event(new.organization_id, new.patient_id, new.admission_id, 'lab',
        'Lab resulted: ' || coalesce(test, 'test'), null, jsonb_build_object('lab_order_id', new.id));
    end if;
  elsif tg_table_name = 'medication_administrations' then
    select m.name into med from intellicare.prescriptions p join intellicare.medications m on m.id = p.medication_id where p.id = new.prescription_id;
    perform intellicare.log_patient_event(new.organization_id, new.patient_id, null, 'medication',
      coalesce(med, 'Medication') || ' ' || new.status, new.dose_given, jsonb_build_object('administration_id', new.id));
  elsif tg_table_name = 'consults' then
    if tg_op = 'INSERT' then
      perform intellicare.log_patient_event(new.organization_id, new.patient_id, new.admission_id, 'consult',
        new.specialty || ' consult requested', new.reason, jsonb_build_object('consult_id', new.id, 'priority', new.priority));
    elsif new.status is distinct from old.status then
      perform intellicare.log_patient_event(new.organization_id, new.patient_id, new.admission_id, 'consult',
        new.specialty || ' consult ' || new.status, new.recommendations, jsonb_build_object('consult_id', new.id));
    end if;
  elsif tg_table_name = 'appointments' and tg_op = 'INSERT' then
    perform intellicare.log_patient_event(new.organization_id, new.patient_id, null, 'appointment',
      'Appointment booked', to_char(new.scheduled_at, 'DD Mon YYYY HH24:MI') || coalesce(' · ' || new.reason, ''), jsonb_build_object('appointment_id', new.id));
  end if;
  return null;
end;
$$;

create trigger prescriptions_timeline after insert or update on intellicare.prescriptions for each row execute function intellicare.timeline_from_record();
create trigger diagnoses_timeline after insert on intellicare.diagnoses for each row execute function intellicare.timeline_from_record();
create trigger lab_orders_timeline after insert or update on intellicare.lab_orders for each row execute function intellicare.timeline_from_record();
create trigger mar_timeline after insert on intellicare.medication_administrations for each row execute function intellicare.timeline_from_record();
create trigger consults_timeline after insert or update on intellicare.consults for each row execute function intellicare.timeline_from_record();
create trigger appointments_timeline after insert on intellicare.appointments for each row execute function intellicare.timeline_from_record();

-- Fill organization/patient on child rows from their parent so clients can't spoof tenancy,
-- and make sure every referenced patient/admission/ward belongs to the row's organization.
create or replace function intellicare.inherit_from_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p_org uuid;
  p_patient uuid;
begin
  if tg_table_name = 'medication_administrations' then
    select organization_id, patient_id into p_org, p_patient from intellicare.prescriptions where id = new.prescription_id;
    if not found then raise exception 'Prescription not found' using errcode = 'P0002'; end if;
    new.organization_id := p_org; new.patient_id := p_patient;
    new.administered_by := coalesce(new.administered_by, auth.uid());
  elsif tg_table_name = 'lab_results' then
    select organization_id, patient_id into p_org, p_patient from intellicare.lab_orders where id = new.order_id;
    if not found then raise exception 'Lab order not found' using errcode = 'P0002'; end if;
    new.organization_id := p_org; new.patient_id := p_patient;
    new.recorded_by := coalesce(new.recorded_by, auth.uid());
  elsif tg_table_name = 'invoice_items' then
    select organization_id into p_org from intellicare.invoices where id = new.invoice_id;
    if not found then raise exception 'Invoice not found' using errcode = 'P0002'; end if;
    new.organization_id := p_org;
  elsif tg_table_name = 'beds' then
    select organization_id into p_org from intellicare.wards where id = new.ward_id;
    if not found or p_org <> new.organization_id then raise exception 'Ward does not belong to this organization' using errcode = '22023'; end if;
  else
    -- tables that carry patient_id (+ optional admission_id) supplied by the client
    select organization_id into p_org from intellicare.patients where id = new.patient_id;
    if not found or p_org <> new.organization_id then
      raise exception 'Patient does not belong to this organization' using errcode = '22023';
    end if;
    if new.admission_id is not null then
      select patient_id into p_patient from intellicare.admissions where id = new.admission_id;
      if not found or p_patient <> new.patient_id then
        raise exception 'Admission does not belong to this patient' using errcode = '22023';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- Appointments/invoices/handovers have no admission column, so they get a narrower check.
create or replace function intellicare.check_patient_tenant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p_org uuid;
begin
  if tg_table_name = 'handovers' then
    if new.ward_id is not null then
      select organization_id into p_org from intellicare.wards where id = new.ward_id;
      if not found or p_org <> new.organization_id then raise exception 'Ward does not belong to this organization' using errcode = '22023'; end if;
    end if;
    return new;
  end if;
  select organization_id into p_org from intellicare.patients where id = new.patient_id;
  if not found or p_org <> new.organization_id then
    raise exception 'Patient does not belong to this organization' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger appointments_tenant before insert or update of patient_id, organization_id on intellicare.appointments for each row execute function intellicare.check_patient_tenant();
create trigger handovers_tenant before insert or update of ward_id, organization_id on intellicare.handovers for each row execute function intellicare.check_patient_tenant();
create trigger admissions_tenant before insert or update of patient_id, organization_id on intellicare.admissions for each row execute function intellicare.check_patient_tenant();
create trigger beds_tenant before insert or update of ward_id, organization_id on intellicare.beds for each row execute function intellicare.inherit_from_parent();

create trigger mar_inherit before insert on intellicare.medication_administrations for each row execute function intellicare.inherit_from_parent();
create trigger lab_results_inherit before insert on intellicare.lab_results for each row execute function intellicare.inherit_from_parent();
create trigger invoice_items_inherit before insert on intellicare.invoice_items for each row execute function intellicare.inherit_from_parent();
create trigger prescriptions_check before insert or update of patient_id, admission_id, organization_id on intellicare.prescriptions for each row execute function intellicare.inherit_from_parent();
create trigger diagnoses_check before insert or update of patient_id, admission_id, organization_id on intellicare.diagnoses for each row execute function intellicare.inherit_from_parent();
create trigger lab_orders_check before insert or update of patient_id, admission_id, organization_id on intellicare.lab_orders for each row execute function intellicare.inherit_from_parent();
create trigger consults_check before insert or update of patient_id, admission_id, organization_id on intellicare.consults for each row execute function intellicare.inherit_from_parent();

-- Stamp author columns from the session so they can't be forged.
create or replace function intellicare.stamp_author()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    case tg_table_name
      when 'patients' then new.created_by := auth.uid();
      when 'prescriptions' then new.prescribed_by := auth.uid();
      when 'lab_orders' then new.ordered_by := auth.uid();
      when 'consults' then new.requested_by := auth.uid();
      when 'handovers' then new.author_id := auth.uid();
      when 'appointments' then new.created_by := auth.uid();
      when 'diagnoses' then new.doctor_id := auth.uid();
      when 'invitations' then new.invited_by := auth.uid();
      else null;
    end case;
  end if;
  return new;
end;
$$;
create trigger patients_author before insert on intellicare.patients for each row execute function intellicare.stamp_author();
create trigger prescriptions_author before insert on intellicare.prescriptions for each row execute function intellicare.stamp_author();
create trigger lab_orders_author before insert on intellicare.lab_orders for each row execute function intellicare.stamp_author();
create trigger consults_author before insert on intellicare.consults for each row execute function intellicare.stamp_author();
create trigger handovers_author before insert on intellicare.handovers for each row execute function intellicare.stamp_author();
create trigger appointments_author before insert on intellicare.appointments for each row execute function intellicare.stamp_author();
create trigger diagnoses_author before insert on intellicare.diagnoses for each row execute function intellicare.stamp_author();
create trigger invitations_author before insert on intellicare.invitations for each row execute function intellicare.stamp_author();

-- Keep lab order status in step with results.
create or replace function intellicare.lab_results_complete_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update intellicare.lab_orders
     set status = 'completed', completed_at = coalesce(completed_at, now())
   where id = new.order_id and status <> 'completed';
  return null;
end;
$$;
create trigger lab_results_complete after insert on intellicare.lab_results for each row execute function intellicare.lab_results_complete_order();

-- ---------------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------------
create or replace function intellicare.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into intellicare.audit_logs (organization_id, table_name, record_id, action, old_data, new_data, actor_id)
  values (
    coalesce((rec ->> 'organization_id')::uuid, case when tg_table_name = 'organization_settings' then (rec ->> 'organization_id')::uuid end),
    tg_table_name, rec ->> 'id', tg_op,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end,
    auth.uid());
  return null;
end;
$$;

create trigger audit_patients after insert or update or delete on intellicare.patients for each row execute function intellicare.audit_row();
create trigger audit_admissions after insert or update or delete on intellicare.admissions for each row execute function intellicare.audit_row();
create trigger audit_prescriptions after insert or update or delete on intellicare.prescriptions for each row execute function intellicare.audit_row();
create trigger audit_memberships after insert or update or delete on intellicare.memberships for each row execute function intellicare.audit_row();
create trigger audit_settings after update on intellicare.organization_settings for each row execute function intellicare.audit_row();
create trigger audit_invoices after insert or update or delete on intellicare.invoices for each row execute function intellicare.audit_row();
create trigger audit_alerts after update on intellicare.alerts for each row execute function intellicare.audit_row();
create trigger audit_lab_results after insert or update or delete on intellicare.lab_results for each row execute function intellicare.audit_row();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Create a new tenant; the caller becomes its admin.
create or replace function intellicare.create_organization(p_name text, p_type intellicare.org_type default 'hospital')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  base text;
  candidate text;
  org uuid;
  n int := 0;
begin
  if uid is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if p_name is null or char_length(trim(p_name)) < 2 then raise exception 'Organization name is too short' using errcode = '22023'; end if;
  perform intellicare.ensure_profile();
  if (select count(*) from intellicare.organizations where created_by = uid) >= 5 then
    raise exception 'Organization limit reached for this account' using errcode = '54000';
  end if;

  base := trim(both '-' from regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g'));
  if char_length(base) < 2 then base := 'org'; end if;
  base := left(base, 48);
  candidate := base;
  while exists (select 1 from intellicare.organizations where slug = candidate) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;

  insert into intellicare.organizations (name, slug, type, created_by) values (trim(p_name), candidate, p_type, uid) returning id into org;
  insert into intellicare.organization_settings (organization_id) values (org);
  insert into intellicare.memberships (organization_id, user_id, role, title) values (org, uid, 'admin', 'Administrator');
  insert into intellicare.departments (organization_id, name) values
    (org, 'Emergency'), (org, 'Critical Care'), (org, 'Internal Medicine'), (org, 'Cardiology'), (org, 'Surgery');
  return org;
end;
$$;

-- Accept every open invitation that matches the signed-in user's email.
create or replace function intellicare.accept_invitations()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  em text;
  inv record;
  n int := 0;
begin
  if uid is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  perform intellicare.ensure_profile();
  select lower(email) into em from auth.users where id = uid and email_confirmed_at is not null;
  if em is null then return 0; end if;

  for inv in
    select * from intellicare.invitations where email = em and accepted_at is null and expires_at > now() for update
  loop
    insert into intellicare.memberships (organization_id, user_id, role, title)
    values (inv.organization_id, uid, inv.role, inv.title)
    on conflict (organization_id, user_id) do update set role = excluded.role, is_active = true, title = coalesce(excluded.title, intellicare.memberships.title);
    if inv.patient_id is not null then
      update intellicare.patients set user_id = uid where id = inv.patient_id and organization_id = inv.organization_id;
    end if;
    update intellicare.invitations set accepted_at = now() where id = inv.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Pending invitations for the signed-in user (they cannot read other orgs' invitation rows directly).
create or replace function intellicare.my_pending_invitations()
returns table (id uuid, organization_id uuid, organization_name text, role intellicare.app_role, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.organization_id, o.name, i.role, i.expires_at
  from intellicare.invitations i
  join intellicare.organizations o on o.id = i.organization_id
  join auth.users u on u.id = auth.uid() and lower(u.email) = i.email and u.email_confirmed_at is not null
  where i.accepted_at is null and i.expires_at > now();
$$;

create or replace function intellicare.admit_patient(
  p_patient uuid, p_bed uuid, p_attending uuid default null, p_reason text default null, p_diagnosis text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  pat record;
  v_ward uuid;
  v_ward_name text;
  v_label text;
  v_status intellicare.bed_status;
  adm uuid;
begin
  select * into pat from intellicare.patients where id = p_patient;
  if not found then raise exception 'Patient not found' using errcode = 'P0002'; end if;
  if not intellicare.is_clinician(pat.organization_id) and not intellicare.has_org_role(pat.organization_id, array['receptionist']::intellicare.app_role[]) then
    raise exception 'Not allowed to admit patients' using errcode = '42501';
  end if;
  if exists (select 1 from intellicare.admissions where patient_id = p_patient and status = 'active') then
    raise exception 'Patient already has an active admission' using errcode = '23505';
  end if;

  if p_bed is not null then
    select b.ward_id, w.name, b.label, b.status into v_ward, v_ward_name, v_label, v_status
      from intellicare.beds b join intellicare.wards w on w.id = b.ward_id
     where b.id = p_bed and b.organization_id = pat.organization_id for update of b;
    if not found then raise exception 'Bed not found' using errcode = 'P0002'; end if;
    if v_status <> 'available' then raise exception 'Bed % is not available', v_label using errcode = '23505'; end if;
  end if;

  if p_attending is not null and not exists (
      select 1 from intellicare.memberships where organization_id = pat.organization_id and user_id = p_attending and is_active and role <> 'patient') then
    raise exception 'Attending clinician is not a member of this organization' using errcode = '22023';
  end if;

  insert into intellicare.admissions (organization_id, patient_id, attending_id, ward_id, bed_id, reason, diagnosis, created_by)
  values (pat.organization_id, p_patient, coalesce(p_attending, auth.uid()), v_ward, p_bed, p_reason, p_diagnosis, auth.uid())
  returning id into adm;

  if p_bed is not null then
    update intellicare.beds set status = 'occupied' where id = p_bed;
  end if;

  perform intellicare.log_patient_event(pat.organization_id, p_patient, adm, 'admission', 'Admitted' || coalesce(' to ' || v_ward_name || ' · Bed ' || v_label, ''),
    p_reason, jsonb_build_object('bed_id', p_bed));
  return adm;
end;
$$;

create or replace function intellicare.transfer_patient(p_admission uuid, p_bed uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  adm record;
  bed record;
begin
  select * into adm from intellicare.admissions where id = p_admission for update;
  if not found or adm.status <> 'active' then raise exception 'Active admission not found' using errcode = 'P0002'; end if;
  if not intellicare.is_clinician(adm.organization_id) then raise exception 'Not allowed' using errcode = '42501'; end if;

  select b.*, w.name as ward_name into bed from intellicare.beds b join intellicare.wards w on w.id = b.ward_id
   where b.id = p_bed and b.organization_id = adm.organization_id for update of b;
  if not found then raise exception 'Bed not found' using errcode = 'P0002'; end if;
  if bed.status <> 'available' then raise exception 'Bed % is not available', bed.label using errcode = '23505'; end if;

  if adm.bed_id is not null then update intellicare.beds set status = 'cleaning' where id = adm.bed_id; end if;
  update intellicare.beds set status = 'occupied' where id = p_bed;
  update intellicare.admissions set bed_id = p_bed, ward_id = bed.ward_id where id = p_admission;
  perform intellicare.log_patient_event(adm.organization_id, adm.patient_id, p_admission, 'transfer',
    'Transferred to ' || bed.ward_name || ' · Bed ' || bed.label, null, jsonb_build_object('from_bed', adm.bed_id, 'to_bed', p_bed));
end;
$$;

-- Build (or rebuild) the draft invoice for an admission from bed-days, medications and labs.
create or replace function intellicare.generate_invoice(p_admission uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  adm record;
  s intellicare.organization_settings%rowtype;
  inv uuid;
  inv_status text;
  days numeric;
  sub numeric;
begin
  select a.*, w.name as ward_name, w.price_per_day into adm
    from intellicare.admissions a left join intellicare.wards w on w.id = a.ward_id where a.id = p_admission;
  if not found then raise exception 'Admission not found' using errcode = 'P0002'; end if;
  if not intellicare.has_org_role(adm.organization_id, array['admin','doctor','head_nurse','receptionist']::intellicare.app_role[]) then
    raise exception 'Not allowed to bill' using errcode = '42501';
  end if;
  select * into s from intellicare.organization_settings where organization_id = adm.organization_id;

  select id, status into inv, inv_status from intellicare.invoices where admission_id = p_admission and status <> 'void';
  if inv is not null and inv_status <> 'draft' then
    return inv; -- issued/paid invoices are immutable
  end if;
  if inv is null then
    insert into intellicare.invoices (organization_id, patient_id, admission_id, currency)
    values (adm.organization_id, adm.patient_id, p_admission, coalesce(s.currency, 'INR')) returning id into inv;
  else
    delete from intellicare.invoice_items where invoice_id = inv;
  end if;

  days := greatest(1, ceil(extract(epoch from (coalesce(adm.discharged_at, now()) - adm.admitted_at)) / 86400.0));
  if adm.price_per_day is not null then
    insert into intellicare.invoice_items (organization_id, invoice_id, item_type, description, quantity, unit_price)
    values (adm.organization_id, inv, 'room', coalesce(adm.ward_name, 'Ward') || ' stay', days, adm.price_per_day);
  end if;

  insert into intellicare.invoice_items (organization_id, invoice_id, item_type, description, quantity, unit_price)
  select adm.organization_id, inv, 'medication', m.name || ' (' || p.dose || ' ' || p.frequency || ')', p.quantity, m.unit_price
    from intellicare.prescriptions p join intellicare.medications m on m.id = p.medication_id
   where p.admission_id = p_admission and p.status <> 'cancelled' and m.unit_price > 0;

  insert into intellicare.invoice_items (organization_id, invoice_id, item_type, description, quantity, unit_price)
  select adm.organization_id, inv, 'lab', t.name, 1, t.price
    from intellicare.lab_orders o join intellicare.lab_tests t on t.id = o.test_id
   where o.admission_id = p_admission and o.status <> 'cancelled' and t.price > 0;

  select coalesce(sum(total), 0) into sub from intellicare.invoice_items where invoice_id = inv;
  update intellicare.invoices
     set subtotal = sub,
         tax = round(greatest(sub - discount, 0) * coalesce(s.tax_rate, 0) / 100, 2),
         total = round(greatest(sub - discount, 0) * (1 + coalesce(s.tax_rate, 0) / 100), 2)
   where id = inv;
  return inv;
end;
$$;

-- Recalculate totals after manual line edits / discount changes on a draft.
create or replace function intellicare.recalculate_invoice(p_invoice uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv record;
  rate numeric;
  sub numeric;
begin
  select * into inv from intellicare.invoices where id = p_invoice;
  if not found then raise exception 'Invoice not found' using errcode = 'P0002'; end if;
  if not intellicare.has_org_role(inv.organization_id, array['admin','receptionist','head_nurse','doctor']::intellicare.app_role[]) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select tax_rate into rate from intellicare.organization_settings where organization_id = inv.organization_id;
  select coalesce(sum(total), 0) into sub from intellicare.invoice_items where invoice_id = p_invoice;
  update intellicare.invoices
     set subtotal = sub,
         tax = round(greatest(sub - discount, 0) * coalesce(rate, 0) / 100, 2),
         total = round(greatest(sub - discount, 0) * (1 + coalesce(rate, 0) / 100), 2)
   where id = p_invoice;
end;
$$;

create or replace function intellicare.discharge_patient(p_admission uuid, p_summary text default null, p_status intellicare.admission_status default 'discharged')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  adm record;
  inv uuid;
begin
  if p_status = 'active' then raise exception 'Invalid discharge status' using errcode = '22023'; end if;
  select * into adm from intellicare.admissions where id = p_admission for update;
  if not found or adm.status <> 'active' then raise exception 'Active admission not found' using errcode = 'P0002'; end if;
  if not intellicare.has_org_role(adm.organization_id, array['admin','doctor','head_nurse']::intellicare.app_role[]) then
    raise exception 'Only doctors, head nurses or admins can discharge' using errcode = '42501';
  end if;

  update intellicare.admissions set status = p_status, discharged_at = now(), discharge_summary = p_summary where id = p_admission;
  if adm.bed_id is not null then update intellicare.beds set status = 'cleaning' where id = adm.bed_id; end if;
  update intellicare.alerts set status = 'resolved', resolved_at = now(), resolved_by = auth.uid(), resolution_note = 'Patient discharged'
   where admission_id = p_admission and status <> 'resolved';
  update intellicare.prescriptions set status = 'completed', end_date = coalesce(end_date, current_date)
   where admission_id = p_admission and status = 'active';

  perform intellicare.log_patient_event(adm.organization_id, adm.patient_id, p_admission, 'discharge',
    case p_status when 'deceased' then 'Deceased' when 'transferred' then 'Transferred out' else 'Discharged' end, p_summary);

  inv := intellicare.generate_invoice(p_admission);
  return inv;
end;
$$;

create or replace function intellicare.acknowledge_alert(p_alert uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  org uuid;
begin
  select organization_id into org from intellicare.alerts where id = p_alert;
  if org is null or not intellicare.is_clinician(org) then raise exception 'Not allowed' using errcode = '42501'; end if;
  update intellicare.alerts set status = 'acknowledged', acknowledged_by = auth.uid(), acknowledged_at = now()
   where id = p_alert and status in ('active', 'escalated');
end;
$$;

create or replace function intellicare.resolve_alert(p_alert uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  org uuid;
begin
  select organization_id into org from intellicare.alerts where id = p_alert;
  if org is null or not intellicare.is_clinician(org) then raise exception 'Not allowed' using errcode = '42501'; end if;
  update intellicare.alerts
     set status = 'resolved', resolved_by = auth.uid(), resolved_at = now(), resolution_note = p_note,
         acknowledged_by = coalesce(acknowledged_by, auth.uid()), acknowledged_at = coalesce(acknowledged_at, now())
   where id = p_alert and status <> 'resolved';
end;
$$;

-- Escalate alerts whose response window has passed. Called by the app (and safe to call from a schedule).
create or replace function intellicare.escalate_overdue_alerts(p_org uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if not intellicare.is_org_staff(p_org) then raise exception 'Not allowed' using errcode = '42501'; end if;
  with up as (
    update intellicare.alerts set status = 'escalated', severity = 'critical'
     where organization_id = p_org and status = 'active' and response_deadline < now()
     returning 1
  ) select count(*) into n from up;
  return n;
end;
$$;

-- Prescribing support
create or replace function intellicare.check_interactions(p_patient uuid, p_medication uuid)
returns table (medication_name text, severity text, description text)
language sql
stable
security invoker
set search_path = ''
as $$
  select m.name, di.severity, di.description
  from intellicare.prescriptions p
  join intellicare.medications m on m.id = p.medication_id
  join intellicare.drug_interactions di
    on (di.drug_a = least(p.medication_id, p_medication) and di.drug_b = greatest(p.medication_id, p_medication))
  where p.patient_id = p_patient and p.status = 'active' and p.medication_id <> p_medication;
$$;

create or replace function intellicare.suggest_medications(p_diagnosis text)
returns table (medication_id uuid, medication_name text, dose text, frequency text, route text, priority smallint)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.medication_id, m.name, s.dose, s.frequency, s.route, s.priority
  from intellicare.medication_suggestions s
  join intellicare.medications m on m.id = s.medication_id
  where p_diagnosis is not null and position(lower(s.diagnosis_keyword) in lower(p_diagnosis)) > 0
  order by s.priority, m.name
  limit 10;
$$;

-- Vital-sign regression for the trend panel (same OLS as the alert pipeline).
create or replace function intellicare.vitals_trend(p_admission uuid, p_window int default 10)
returns table (vital text, slope numeric, r2 numeric, delta numeric, n int)
language sql
stable
security invoker
set search_path = ''
as $$
  with recent as (
    select heart_rate::numeric hr, systolic_bp::numeric sbp, spo2::numeric spo2, temperature::numeric temp, respiratory_rate::numeric rr,
           row_number() over (order by recorded_at) x, recorded_at
    from (select * from intellicare.vitals where admission_id = p_admission order by recorded_at desc limit least(greatest(p_window, 3), 100)) r
  ), firstlast as (
    select (array_agg(hr order by x))[1] hr0, (array_agg(hr order by x desc))[1] hr1,
           (array_agg(sbp order by x))[1] sbp0, (array_agg(sbp order by x desc))[1] sbp1,
           (array_agg(spo2 order by x))[1] spo20, (array_agg(spo2 order by x desc))[1] spo21,
           (array_agg(temp order by x))[1] temp0, (array_agg(temp order by x desc))[1] temp1,
           (array_agg(rr order by x))[1] rr0, (array_agg(rr order by x desc))[1] rr1,
           count(*)::int n,
           regr_slope(hr, x) hs, regr_r2(hr, x) hr2, regr_slope(sbp, x) bs, regr_r2(sbp, x) br2,
           regr_slope(spo2, x) ss, regr_r2(spo2, x) sr2, regr_slope(temp, x) ts, regr_r2(temp, x) tr2,
           regr_slope(rr, x) rs, regr_r2(rr, x) rr2
    from recent
  )
  select * from (
    select 'heart_rate', round(hs::numeric, 3), round(hr2::numeric, 3), hr1 - hr0, n from firstlast
    union all select 'systolic_bp', round(bs::numeric, 3), round(br2::numeric, 3), sbp1 - sbp0, n from firstlast
    union all select 'spo2', round(ss::numeric, 3), round(sr2::numeric, 3), spo21 - spo20, n from firstlast
    union all select 'temperature', round(ts::numeric, 3), round(tr2::numeric, 3), temp1 - temp0, n from firstlast
    union all select 'respiratory_rate', round(rs::numeric, 3), round(rr2::numeric, 3), rr1 - rr0, n from firstlast
  ) q;
$$;

-- One round-trip for the command-center KPIs.
create or replace function intellicare.dashboard_stats(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not intellicare.is_org_staff(p_org) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'active_admissions', (select count(*) from intellicare.admissions where organization_id = p_org and status = 'active'),
    'total_patients', (select count(*) from intellicare.patients where organization_id = p_org),
    'beds_total', (select count(*) from intellicare.beds where organization_id = p_org),
    'beds_occupied', (select count(*) from intellicare.beds where organization_id = p_org and status = 'occupied'),
    'icu_total', (select count(*) from intellicare.beds where organization_id = p_org and is_icu),
    'icu_occupied', (select count(*) from intellicare.beds where organization_id = p_org and is_icu and status = 'occupied'),
    'alerts_open', (select count(*) from intellicare.alerts where organization_id = p_org and status in ('active','escalated')),
    'alerts_critical', (select count(*) from intellicare.alerts where organization_id = p_org and status in ('active','escalated') and severity = 'critical'),
    'high_risk_patients', (select count(*) from intellicare.admissions where organization_id = p_org and status = 'active' and latest_ews_category in ('high','urgent')),
    'appointments_today', (select count(*) from intellicare.appointments where organization_id = p_org
                             and scheduled_at >= date_trunc('day', now()) and scheduled_at < date_trunc('day', now()) + interval '1 day'),
    'labs_pending', (select count(*) from intellicare.lab_orders where organization_id = p_org and status in ('ordered','collected','in_progress')),
    'consults_pending', (select count(*) from intellicare.consults where organization_id = p_org and status in ('pending','accepted')),
    'avg_length_of_stay_days', (select round(avg(extract(epoch from (discharged_at - admitted_at)) / 86400.0)::numeric, 1)
                                  from intellicare.admissions where organization_id = p_org and discharged_at is not null
                                   and discharged_at > now() - interval '90 days'),
    'mean_ack_minutes', (select round(avg(extract(epoch from (acknowledged_at - triggered_at)) / 60.0)::numeric, 1)
                           from intellicare.alerts where organization_id = p_org and acknowledged_at is not null and triggered_at > now() - interval '7 days'),
    'revenue_30d', (select coalesce(sum(total), 0) from intellicare.invoices where organization_id = p_org and status = 'paid' and paid_at > now() - interval '30 days'),
    'outstanding', (select coalesce(sum(total), 0) from intellicare.invoices where organization_id = p_org and status = 'issued'),
    'ews_distribution', (select coalesce(jsonb_object_agg(cat, n), '{}'::jsonb) from (
                            select coalesce(latest_ews_category::text, 'none') cat, count(*) n from intellicare.admissions
                             where organization_id = p_org and status = 'active' group by 1) d),
    'admissions_trend', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'admitted', a, 'discharged', di) order by d), '[]'::jsonb) from (
                            select g.d,
                              (select count(*) from intellicare.admissions x where x.organization_id = p_org and x.admitted_at >= g.d and x.admitted_at < g.d + interval '1 day') a,
                              (select count(*) from intellicare.admissions x where x.organization_id = p_org and x.discharged_at >= g.d and x.discharged_at < g.d + interval '1 day') di
                            from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') g(d)) t),
    'ward_occupancy', (select coalesce(jsonb_agg(jsonb_build_object('ward', w.name, 'type', w.ward_type, 'total', w.total, 'occupied', w.occ) order by w.name), '[]'::jsonb) from (
                            select wa.name, wa.ward_type, count(b.id) total, count(b.id) filter (where b.status = 'occupied') occ
                            from intellicare.wards wa left join intellicare.beds b on b.ward_id = wa.id
                            where wa.organization_id = p_org group by wa.id) w)
  ) into result;
  return result;
end;
$$;
