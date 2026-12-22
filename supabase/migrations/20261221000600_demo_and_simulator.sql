-- IntelliCare — one-click demo workspace and a bedside-monitor simulator.
-- Both run inside the database, so the app needs no extra server to show live data.

-- Pseudo-random but stable "personality" per admission: 0 = stable, 1 = watch, 2 = deteriorating.
create or replace function intellicare.demo_profile(p_admission uuid)
returns int
language sql
immutable
set search_path = ''
as $$
  select case (('x' || substr(md5(p_admission::text), 1, 2))::bit(8)::int % 6)
    when 0 then 2 when 1 then 1 when 2 then 1 else 0 end;
$$;

-- Generate one physiologically plausible reading from the previous one.
create or replace function intellicare.next_vitals(
  p_profile int, p_prev_hr numeric, p_prev_sbp numeric, p_prev_spo2 numeric, p_prev_temp numeric, p_prev_rr numeric, p_step int
)
returns table (hr smallint, sbp smallint, dbp smallint, spo2 numeric, temp numeric, rr smallint)
language plpgsql
volatile
set search_path = ''
as $$
declare
  -- deteriorators drift toward a NEWS2 of roughly 6-8 over ~30 readings; "watch" patients sit around 2-3
  drift numeric := case p_profile when 2 then least(p_step, 30) / 30.0 * 0.95 else 0 end;
  base_hr numeric := case p_profile when 0 then 78 when 1 then 88 else 84 + 30 * drift end;
  base_sbp numeric := case p_profile when 0 then 124 when 1 then 116 else 120 - 24 * drift end;
  base_spo2 numeric := case p_profile when 0 then 98 when 1 then 95.2 else 97 - 5 * drift end;
  base_temp numeric := case p_profile when 0 then 36.8 when 1 then 37.4 else 37 + 1.3 * drift end;
  base_rr numeric := case p_profile when 0 then 15 when 1 then 20 else 17 + 8 * drift end;
  a numeric := 0.35; -- pull toward baseline (temporal smoothing)
  v_hr numeric; v_sbp numeric; v_spo2 numeric; v_temp numeric; v_rr numeric;
begin
  v_hr   := coalesce(p_prev_hr, base_hr)     * (1 - a) + base_hr * a   + (random() - 0.5) * 8;
  v_sbp  := coalesce(p_prev_sbp, base_sbp)   * (1 - a) + base_sbp * a  + (random() - 0.5) * 10;
  v_spo2 := coalesce(p_prev_spo2, base_spo2) * (1 - a) + base_spo2 * a + (random() - 0.5) * 1.6;
  v_temp := coalesce(p_prev_temp, base_temp) * (1 - a) + base_temp * a + (random() - 0.5) * 0.3;
  v_rr   := coalesce(p_prev_rr, base_rr)     * (1 - a) + base_rr * a   + (random() - 0.5) * 3;
  hr   := greatest(35, least(190, round(v_hr)))::smallint;
  sbp  := greatest(65, least(220, round(v_sbp)))::smallint;
  dbp  := greatest(40, least(130, round(v_sbp * 0.62 + (random() - 0.5) * 6)))::smallint;
  spo2 := greatest(78, least(100, round(v_spo2, 1)));
  temp := greatest(34.5, least(41.5, round(v_temp, 1)));
  rr   := greatest(8, least(40, round(v_rr)))::smallint;
  return next;
end;
$$;

-- Insert one reading for every active admission (call every few seconds for a live demo).
create or replace function intellicare.simulate_vitals_tick(p_org uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  adm record;
  prev record;
  nv record;
  steps int;
  n int := 0;
begin
  if not intellicare.is_clinician(p_org) then raise exception 'Not allowed' using errcode = '42501'; end if;
  for adm in
    select id from intellicare.admissions where organization_id = p_org and status = 'active' order by admitted_at limit 60
  loop
    select heart_rate, systolic_bp, spo2, temperature, respiratory_rate into prev
      from intellicare.vitals where admission_id = adm.id order by recorded_at desc limit 1;
    select count(*) into steps from intellicare.vitals where admission_id = adm.id and recorded_at > now() - interval '3 hours';
    select * into nv from intellicare.next_vitals(intellicare.demo_profile(adm.id), prev.heart_rate, prev.systolic_bp, prev.spo2, prev.temperature, prev.respiratory_rate, steps);
    insert into intellicare.vitals (admission_id, organization_id, patient_id, heart_rate, systolic_bp, diastolic_bp, spo2, temperature, respiratory_rate,
                               on_oxygen, source, recorded_by)
    select adm.id, p_org, a.patient_id, nv.hr, nv.sbp, nv.dbp, nv.spo2, nv.temp, nv.rr, nv.spo2 < 92, 'simulator', auth.uid()
      from intellicare.admissions a where a.id = adm.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Populate an empty workspace with realistic wards, patients, admissions, vitals, labs and billing.
create or replace function intellicare.seed_demo_data(p_org uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  pid uuid;
  adm uuid;
  bed_rec record;
  p_hr numeric; p_sbp numeric; p_spo2 numeric; p_temp numeric; p_rr numeric;
  nv record;
  t0 timestamptz;
  names text[] := array[
    'Aarav Sharma','Diya Iyer','Vihaan Reddy','Ananya Nair','Arjun Menon','Ishita Rao','Kabir Malhotra','Meera Krishnan',
    'Rohan Gupta','Saanvi Pillai','Aditya Verma','Kavya Subramaniam','Reyansh Joshi','Priya Venkatesh','Dhruv Kapoor',
    'Lakshmi Narayanan','Vivaan Chatterjee','Nisha Bhat','Karthik Raman','Pooja Desai','Siddharth Bose','Aditi Kulkarni',
    'Rahul Mehta','Sneha Hegde','Farhan Qureshi','Tara Fernandes','Manish Agarwal','Gauri Patil','Imran Sheikh','Sunita Das',
    'Harish Gowda','Neha Sinha'];
  reasons text[] := array[
    'Community-acquired pneumonia','Acute decompensated heart failure','NSTEMI','Sepsis, urinary source','COPD exacerbation',
    'Diabetic ketoacidosis','Post-op laparoscopic cholecystectomy','Acute pancreatitis','Asthma exacerbation','Hypertensive urgency',
    'Upper GI bleed','Cellulitis of left leg','Acute kidney injury','Atrial fibrillation with RVR','Dengue fever'];
  bloods text[] := array['A+','B+','O+','AB+','O-','A-','B-'];
  allergy text[] := array[null,null,null,'Penicillin','Sulfa drugs',null,'NSAIDs',null,'Latex',null];
  conditions text[] := array['Hypertension','Type 2 diabetes','Asthma',null,'CKD stage 3','Hypothyroidism',null,'COPD',null,'Coronary artery disease'];
  pat_ids uuid[] := '{}'::uuid[];
  ward_cfg jsonb := '[
    {"name":"Intensive Care Unit","type":"icu","floor":"2","price":6500,"beds":8,"prefix":"ICU","icu":true},
    {"name":"Cardiac Care Unit","type":"cardiac","floor":"3","price":4500,"beds":6,"prefix":"CCU","icu":true},
    {"name":"General Medicine A","type":"general","floor":"4","price":1800,"beds":12,"prefix":"GMA","icu":false},
    {"name":"Surgical Ward","type":"surgical","floor":"5","price":2500,"beds":10,"prefix":"SUR","icu":false},
    {"name":"Emergency Observation","type":"emergency","floor":"G","price":3000,"beds":6,"prefix":"ER","icu":false}
  ]'::jsonb;
  cfg jsonb;
  ward_id uuid;
  test record;
  ord uuid;
  med record;
  n_adm int := 0;
begin
  if not intellicare.is_org_admin(p_org) then raise exception 'Only admins can load demo data' using errcode = '42501'; end if;
  if exists (select 1 from intellicare.patients where organization_id = p_org) or exists (select 1 from intellicare.wards where organization_id = p_org) then
    raise exception 'Demo data can only be loaded into an empty workspace' using errcode = '55000';
  end if;

  -- Wards & beds
  for cfg in select * from jsonb_array_elements(ward_cfg) loop
    insert into intellicare.wards (organization_id, name, ward_type, floor, price_per_day)
    values (p_org, cfg ->> 'name', (cfg ->> 'type')::intellicare.ward_type, cfg ->> 'floor', (cfg ->> 'price')::numeric)
    returning id into ward_id;
    for j in 1 .. (cfg ->> 'beds')::int loop
      insert into intellicare.beds (organization_id, ward_id, label, is_icu)
      values (p_org, ward_id, (cfg ->> 'prefix') || '-' || lpad(j::text, 2, '0'), (cfg ->> 'icu')::boolean);
    end loop;
  end loop;

  -- Patients
  for i in 1 .. array_length(names, 1) loop
    insert into intellicare.patients (organization_id, full_name, date_of_birth, gender, blood_group, phone, emergency_contact, address, allergies, chronic_conditions)
    values (p_org, names[i],
      (current_date - ((22 + (i * 37) % 60) * 365 + (i * 53) % 300))::date,
      (case when i % 2 = 0 then 'female' else 'male' end)::intellicare.gender,
      bloods[1 + i % array_length(bloods, 1)],
      '+91 9' || lpad(((i * 7919) % 1000000000)::text, 9, '0'),
      '+91 8' || lpad(((i * 104729) % 1000000000)::text, 9, '0'),
      (array['Chennai','Bengaluru','Hyderabad','Kochi','Coimbatore','Madurai'])[1 + i % 6] || ', India',
      allergy[1 + i % array_length(allergy, 1)],
      conditions[1 + i % array_length(conditions, 1)])
    returning id into pid;
    pat_ids := pat_ids || pid;
  end loop;

  -- Historic (discharged) stays over the last two weeks: drive the charts, LOS and billing.
  for i in 21 .. 32 loop
    t0 := now() - make_interval(days => 2 + (i % 12), hours => i);
    insert into intellicare.admissions (organization_id, patient_id, attending_id, ward_id, status, reason, diagnosis, admitted_at, discharged_at, discharge_summary, created_by)
    select p_org, pat_ids[i], uid, w2.id, 'discharged', reasons[1 + i % array_length(reasons, 1)], reasons[1 + i % array_length(reasons, 1)],
           t0, t0 + make_interval(days => 1 + i % 4, hours => 3), 'Recovered well. Follow-up in OPD in 2 weeks.', uid
      from intellicare.wards w2 where w2.organization_id = p_org order by w2.name offset (i % 5) limit 1
    returning id into adm;
    perform intellicare.generate_invoice(adm);
    update intellicare.invoices i2 set status = case when i % 3 = 0 then 'issued' else 'paid' end,
           created_at = a2.discharged_at, issued_at = a2.discharged_at,
           paid_at = case when i % 3 = 0 then null else least(now(), a2.discharged_at + make_interval(days => 1 + i % 3)) end,
           due_at = a2.discharged_at + interval '14 days'
      from intellicare.admissions a2
     where i2.admission_id = adm and a2.id = adm;
  end loop;

  -- Active admissions with six hours of observations each.
  for i in 1 .. 20 loop
    select b.id, b.ward_id into bed_rec from intellicare.beds b
      join intellicare.wards wa on wa.id = b.ward_id
     where b.organization_id = p_org and b.status = 'available'
     order by (case when i <= 6 then (case when b.is_icu then 0 else 1 end) else (case when b.is_icu then 1 else 0 end) end), wa.name, b.label
     limit 1;
    insert into intellicare.admissions (organization_id, patient_id, attending_id, ward_id, bed_id, reason, diagnosis, admitted_at, created_by)
    values (p_org, pat_ids[i], uid, bed_rec.ward_id, bed_rec.id, reasons[1 + i % array_length(reasons, 1)], reasons[1 + i % array_length(reasons, 1)],
            now() - make_interval(hours => 8 + i * 3), uid)
    returning id into adm;
    update intellicare.beds set status = 'occupied' where id = bed_rec.id;
    insert into intellicare.patient_events (organization_id, patient_id, admission_id, event_type, title, description, created_by, created_at)
    values (p_org, pat_ids[i], adm, 'admission', 'Admitted', reasons[1 + i % array_length(reasons, 1)], uid, now() - make_interval(hours => 8 + i * 3));
    insert into intellicare.diagnoses (organization_id, admission_id, patient_id, description, severity, kind)
    values (p_org, adm, pat_ids[i], reasons[1 + i % array_length(reasons, 1)], (array['mild','moderate','severe'])[1 + i % 3], 'primary');

    p_hr := null; p_sbp := null; p_spo2 := null; p_temp := null; p_rr := null;
    for j in 0 .. 23 loop
      select * into nv from intellicare.next_vitals(intellicare.demo_profile(adm), p_hr, p_sbp, p_spo2, p_temp, p_rr, j);
      insert into intellicare.vitals (admission_id, organization_id, patient_id, recorded_at, heart_rate, systolic_bp, diastolic_bp, spo2, temperature,
                                 respiratory_rate, on_oxygen, source, recorded_by)
      values (adm, p_org, pat_ids[i], now() - make_interval(mins => (23 - j) * 15), nv.hr, nv.sbp, nv.dbp, nv.spo2, nv.temp, nv.rr,
              nv.spo2 < 92, 'simulator', uid);
      p_hr := nv.hr; p_sbp := nv.sbp; p_spo2 := nv.spo2; p_temp := nv.temp; p_rr := nv.rr;
    end loop;

    -- A couple of medications per stay
    for med in
      select s.medication_id, s.dose, s.frequency, s.route from intellicare.medication_suggestions s
       where position(lower(s.diagnosis_keyword) in lower(reasons[1 + i % array_length(reasons, 1)])) > 0 limit 2
    loop
      insert into intellicare.prescriptions (organization_id, admission_id, patient_id, medication_id, prescribed_by, dose, frequency, route, quantity)
      values (p_org, adm, pat_ids[i], med.medication_id, uid, med.dose, med.frequency, med.route, 6);
    end loop;
    if i % 2 = 0 then
      insert into intellicare.prescriptions (organization_id, admission_id, patient_id, medication_id, prescribed_by, dose, frequency, route, quantity)
      select p_org, adm, pat_ids[i], m.id, uid, '1 g', 'QDS PRN', 'oral', 8 from intellicare.medications m
       where m.name = 'Paracetamol 500mg' and m.organization_id is null;
    end if;

    -- Labs: one resulted, one pending
    select * into test from intellicare.lab_tests where organization_id is null and name = 'Complete Blood Count';
    insert into intellicare.lab_orders (organization_id, patient_id, admission_id, test_id, ordered_by, priority, status, ordered_at, collected_at)
    values (p_org, pat_ids[i], adm, test.id, uid, 'routine', 'collected', now() - interval '5 hours', now() - interval '4 hours')
    returning id into ord;
    insert into intellicare.lab_results (organization_id, order_id, patient_id, parameter, value, unit, reference_range, is_abnormal, recorded_by)
    values
      (p_org, ord, pat_ids[i], 'Haemoglobin', (11 + (i % 5))::text, 'g/dL', '12 - 16', (11 + (i % 5)) < 12, uid),
      (p_org, ord, pat_ids[i], 'WBC', (6 + (i * 3) % 12)::text, 'x10^9/L', '4 - 11', (6 + (i * 3) % 12) > 11, uid),
      (p_org, ord, pat_ids[i], 'Platelets', (150 + (i * 37) % 250)::text, 'x10^9/L', '150 - 400', false, uid);
    select * into test from intellicare.lab_tests where organization_id is null
       and name = (array['C-Reactive Protein','Troponin I','Serum Lactate','Basic Metabolic Panel'])[1 + i % 4];
    insert into intellicare.lab_orders (organization_id, patient_id, admission_id, test_id, ordered_by, priority, status, ordered_at)
    values (p_org, pat_ids[i], adm, test.id, uid, (array['routine','urgent','stat'])[1 + i % 3], 'ordered', now() - make_interval(mins => 20 + i * 4));
    n_adm := n_adm + 1;
  end loop;

  -- Older alerts are already dealt with; keep only the newest open alert of each kind per stay.
  update intellicare.alerts a set status = 'resolved', resolved_at = a.triggered_at + interval '12 minutes', resolved_by = uid,
         acknowledged_by = uid, acknowledged_at = a.triggered_at + interval '4 minutes', resolution_note = 'Reviewed at bedside'
   where a.organization_id = p_org and a.status = 'active'
     and exists (select 1 from intellicare.alerts b where b.admission_id = a.admission_id and b.alert_type = a.alert_type and b.triggered_at > a.triggered_at);
  update intellicare.alerts set status = 'resolved', resolved_at = triggered_at + interval '12 minutes', resolved_by = uid,
         acknowledged_by = uid, acknowledged_at = triggered_at + interval '4 minutes', resolution_note = 'Reviewed at bedside'
   where organization_id = p_org and triggered_at < now() - interval '1 hour';
  update intellicare.alerts set response_deadline = now() + interval '15 minutes'
   where organization_id = p_org and status = 'active';
  update intellicare.notifications set is_read = true
   where organization_id = p_org and user_id = uid and created_at < now() - interval '1 hour';

  -- Outpatient appointments
  for i in 1 .. 14 loop
    insert into intellicare.appointments (organization_id, patient_id, doctor_id, scheduled_at, duration_minutes, status, reason, location, created_by)
    values (p_org, pat_ids[20 + (i % 12) + 1], uid,
            date_trunc('day', now()) + make_interval(days => i / 7, hours => 9 + (i % 7), mins => (i % 2) * 30), 20,
            case when i <= 2 then 'completed' when i = 3 then 'checked_in' else 'scheduled' end,
            (array['Follow-up review','Medication review','Post-discharge check','New consultation','Lab results discussion'])[1 + i % 5],
            'OPD Room ' || (1 + i % 4), uid);
  end loop;

  -- Consults, handover, fleet
  insert into intellicare.consults (organization_id, patient_id, admission_id, requested_by, specialty, priority, reason, status)
  select p_org, a.patient_id, a.id, uid, x.spec, x.pri, x.reason, x.status
    from (values (1, 'Cardiology', 'urgent', 'Troponin rising, ECG changes in lateral leads', 'pending'),
                 (2, 'Nephrology', 'routine', 'Creatinine trending up, advise on fluids', 'accepted'),
                 (3, 'Pulmonology', 'urgent', 'Increasing oxygen requirement', 'pending'),
                 (4, 'Endocrinology', 'routine', 'Insulin titration plan before discharge', 'completed')) x(k, spec, pri, reason, status)
    join lateral (select * from intellicare.admissions where organization_id = p_org and status = 'active' order by admitted_at offset x.k limit 1) a on true;
  update intellicare.consults set findings = 'Reviewed. Glucose control acceptable on current regimen.',
         recommendations = 'Continue basal-bolus; discharge on metformin 500 mg BD.', completed_at = now() - interval '1 hour', assigned_to = uid
   where organization_id = p_org and status = 'completed';

  insert into intellicare.handovers (organization_id, ward_id, author_id, shift, summary, patient_updates)
  select p_org, wa.id, uid, 'morning', 'Two patients on close watch for rising NEWS2. One pending cardiology review. Bed ICU-07 being cleaned.',
         '[{"patient":"Aarav Sharma","update":"On 2L O2, SpO2 93-94%. Repeat ABG at 14:00."},{"patient":"Diya Iyer","update":"Stable, plan step-down tomorrow."}]'::jsonb
    from intellicare.wards wa where wa.organization_id = p_org and wa.ward_type = 'icu' limit 1;

  insert into intellicare.ambulances (organization_id, call_sign, vehicle_type, status, crew, patient_name, destination, eta_minutes, lat, lng) values
    (p_org, 'AMB-101', 'ALS', 'en_route', 'R. Kumar, S. Devi', 'Unknown male, RTA', 'Emergency', 7, 13.0569, 80.2425),
    (p_org, 'AMB-102', 'BLS', 'available', 'M. Joseph, A. Khan', null, null, null, 13.0827, 80.2707),
    (p_org, 'AMB-103', 'ALS', 'dispatched', 'P. Raj, L. Thomas', 'Chest pain, 64F', 'Cardiac Care Unit', 14, 13.0108, 80.2206),
    (p_org, 'AMB-104', 'neonatal', 'at_hospital', 'K. Mary, V. Prasad', 'Neonate transfer', 'NICU', 0, 13.0674, 80.2376),
    (p_org, 'AMB-105', 'patient_transport', 'offline', null, null, null, null, 13.0400, 80.2500);

  return jsonb_build_object('patients', array_length(pat_ids, 1), 'active_admissions', n_adm);
end;
$$;

revoke execute on function intellicare.seed_demo_data(uuid) from public, anon;
revoke execute on function intellicare.simulate_vitals_tick(uuid) from public, anon;
grant execute on function intellicare.seed_demo_data(uuid), intellicare.simulate_vitals_tick(uuid) to authenticated;
revoke execute on function intellicare.next_vitals(int, numeric, numeric, numeric, numeric, numeric, int), intellicare.demo_profile(uuid) from public, anon;
