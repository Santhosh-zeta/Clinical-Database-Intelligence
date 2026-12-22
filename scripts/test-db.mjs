#!/usr/bin/env node
// Integration tests for the Supabase schema: tenancy, RLS, NEWS2 pipeline, admission workflow, billing.
// Run against a LOCAL stack only:  npx supabase start && npm run test:db
import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const anon = process.env.SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!anon || !service) {
  console.error('Set SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (see `npx supabase status -o env`).');
  process.exit(1);
}
if (!/127\.0\.0\.1|localhost/.test(url)) {
  console.error('Refusing to run against a non-local Supabase URL.');
  process.exit(1);
}

const admin = createClient(url, service, { auth: { persistSession: false }, db: { schema: 'intellicare' } });
const stamp = Date.now();
let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}\n    ${err.message}`);
    process.exitCode = 1;
  }
}

async function userClient(label, app = 'intellicare') {
  const email = `${label}-${stamp}@example.test`;
  const password = `Pw-${stamp}-${label}!`;
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: label, app } });
  if (error) throw error;
  const c = createClient(url, anon, { auth: { persistSession: false }, db: { schema: 'intellicare' } });
  const { data, error: e2 } = await c.auth.signInWithPassword({ email, password });
  if (e2) throw e2;
  return { client: c, id: data.user.id, email };
}

const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

console.log('IntelliCare database tests');
const alice = await userClient('alice'); // admin of org A
const bob = await userClient('bob');     // admin of org B
const nina = await userClient('nina');   // nurse invited into org A
const paul = await userClient('paul');   // patient-portal user in org A

let orgA, orgB, patientId, admissionId, bedId;

await test('create_organization makes caller admin and seeds settings', async () => {
  orgA = must(await alice.client.rpc('create_organization', { p_name: 'Apollo Test Hospital' }));
  orgB = must(await bob.client.rpc('create_organization', { p_name: 'Bayview Clinic', p_type: 'clinic' }));
  const m = must(await alice.client.from('memberships').select('role').eq('organization_id', orgA).single());
  assert.equal(m.role, 'admin');
  const s = must(await alice.client.from('organization_settings').select('ews_high_threshold').eq('organization_id', orgA).single());
  assert.equal(s.ews_high_threshold, 5);
});

await test('seed_demo_data fills an empty workspace and refuses a second run', async () => {
  const r = must(await alice.client.rpc('seed_demo_data', { p_org: orgA }));
  assert.equal(r.active_admissions, 20);
  const again = await alice.client.rpc('seed_demo_data', { p_org: orgA });
  assert.ok(again.error, 'second seed should fail');
});

await test('tenant isolation: org B admin sees nothing from org A', async () => {
  const pts = must(await bob.client.from('patients').select('id').eq('organization_id', orgA));
  assert.equal(pts.length, 0);
  const vit = must(await bob.client.from('vitals').select('id').limit(5));
  assert.equal(vit.length, 0);
  const stats = await bob.client.rpc('dashboard_stats', { p_org: orgA });
  assert.ok(stats.error, 'dashboard_stats must reject non-members');
  const ins = await bob.client.from('patients').insert({ organization_id: orgA, full_name: 'Intruder', date_of_birth: '1990-01-01', gender: 'male' });
  assert.ok(ins.error, 'cross-tenant insert must fail');
});

await test('demo vitals produced NEWS2 scores and alerts', async () => {
  const { count, error } = await alice.client.from('ews_scores').select('id', { count: 'exact', head: true }).eq('organization_id', orgA);
  if (error) throw new Error(error.message);
  assert.equal(count, 480);
  const open = must(await alice.client.from('alerts').select('id').eq('organization_id', orgA).in('status', ['active', 'escalated']));
  assert.ok(open.length > 0, 'deteriorating demo patients should have live alerts');
  const stats = must(await alice.client.rpc('dashboard_stats', { p_org: orgA }));
  assert.equal(stats.active_admissions, 20);
  assert.equal(stats.beds_occupied, 20);
});

await test('invitation flow: nurse joins with the invited role', async () => {
  must(await alice.client.from('invitations').insert({ organization_id: orgA, email: nina.email, role: 'nurse', title: 'Staff Nurse' }));
  const pending = must(await nina.client.rpc('my_pending_invitations'));
  assert.equal(pending.length, 1);
  const n = must(await nina.client.rpc('accept_invitations'));
  assert.equal(n, 1);
  const m = must(await nina.client.from('memberships').select('role').eq('organization_id', orgA).eq('user_id', nina.id).single());
  assert.equal(m.role, 'nurse');
});

await test('admit_patient occupies a bed and blocks double-booking', async () => {
  patientId = must(await alice.client.from('patients')
    .insert({ organization_id: orgA, full_name: 'Test Patient', date_of_birth: '1958-04-02', gender: 'female', allergies: 'Penicillin' })
    .select('id').single()).id;
  bedId = must(await alice.client.from('beds').select('id').eq('organization_id', orgA).eq('status', 'available').limit(1).single()).id;
  admissionId = must(await nina.client.rpc('admit_patient', { p_patient: patientId, p_bed: bedId, p_reason: 'Sepsis, urinary source' }));
  const bed = must(await alice.client.from('beds').select('status').eq('id', bedId).single());
  assert.equal(bed.status, 'occupied');
  const again = await alice.client.rpc('admit_patient', { p_patient: patientId, p_bed: bedId });
  assert.ok(again.error);
});

await test('admit_patient works without a bed', async () => {
  const pid = must(await alice.client.from('patients').insert({ organization_id: orgA, full_name: 'No Bed', date_of_birth: '1990-02-02', gender: 'other' }).select('id').single()).id;
  const adm = must(await alice.client.rpc('admit_patient', { p_patient: pid, p_bed: null, p_reason: 'Observation' }));
  const row = must(await alice.client.from('admissions').select('bed_id, status').eq('id', adm).single());
  assert.equal(row.bed_id, null);
  assert.equal(row.status, 'active');
});

await test('NEWS2 pipeline: critical vitals raise EWS + threshold alerts and notify', async () => {
  must(await nina.client.from('vitals').insert({
    admission_id: admissionId, heart_rate: 138, systolic_bp: 86, diastolic_bp: 50, spo2: 89, temperature: 39.4, respiratory_rate: 28,
    consciousness: 'voice', on_oxygen: true,
    organization_id: orgB, patient_id: patientId, // spoofed org must be overwritten by the trigger
  }));
  const score = must(await alice.client.from('ews_scores').select('*').eq('admission_id', admissionId).single());
  // rr 3 + spo2 3 + o2 2 + bp 3 + hr 3 + avpu 3 + temp 2 = 19
  assert.equal(score.total_score, 19);
  assert.equal(score.category, 'urgent');
  assert.equal(score.organization_id, orgA);
  const alerts = must(await alice.client.from('alerts').select('alert_type,severity').eq('admission_id', admissionId));
  const types = alerts.map((a) => a.alert_type).sort();
  assert.deepEqual(types, ['EWS', 'THRESHOLD']);
  const notes = must(await alice.client.from('notifications').select('id').ilike('title', 'Test Patient%'));
  assert.ok(notes.length >= 1);
  const adm = must(await alice.client.from('admissions').select('latest_ews_score').eq('id', admissionId).single());
  assert.equal(adm.latest_ews_score, 19);
});

await test('alert cooldown suppresses duplicates; acknowledge + resolve work', async () => {
  must(await nina.client.from('vitals').insert({ admission_id: admissionId, heart_rate: 140, systolic_bp: 85, spo2: 88, temperature: 39.5, respiratory_rate: 30 }));
  const alerts = must(await alice.client.from('alerts').select('id,alert_type,status').eq('admission_id', admissionId));
  assert.equal(alerts.length, 2);
  const ews = alerts.find((a) => a.alert_type === 'EWS');
  must(await nina.client.rpc('acknowledge_alert', { p_alert: ews.id }));
  must(await nina.client.rpc('resolve_alert', { p_alert: ews.id, p_note: 'Fluids started' }));
  const after = must(await alice.client.from('alerts').select('status,acknowledged_by').eq('id', ews.id).single());
  assert.equal(after.status, 'resolved');
  assert.equal(after.acknowledged_by, nina.id);
});

await test('trend detection fires on a steady deterioration', async () => {
  const pid = must(await alice.client.from('patients').insert({ organization_id: orgA, full_name: 'Trend Patient', date_of_birth: '1970-01-01', gender: 'male' }).select('id').single()).id;
  const bed = must(await alice.client.from('beds').select('id').eq('organization_id', orgA).eq('status', 'available').limit(1).single()).id;
  const adm = must(await alice.client.rpc('admit_patient', { p_patient: pid, p_bed: bed }));
  for (let k = 0; k < 8; k++) {
    must(await nina.client.from('vitals').insert({ admission_id: adm, heart_rate: 80 + k * 5, systolic_bp: 125, spo2: 98, temperature: 36.8, respiratory_rate: 16,
      recorded_at: new Date(Date.now() - (8 - k) * 60000).toISOString() }));
  }
  const t = must(await alice.client.from('alerts').select('message').eq('admission_id', adm).eq('alert_type', 'TREND'));
  assert.equal(t.length, 1);
  assert.match(t[0].message, /Heart rate rising/);
  const trend = must(await alice.client.rpc('vitals_trend', { p_admission: adm, p_window: 10 }));
  assert.ok(Number(trend.find((r) => r.vital === 'heart_rate').slope) >= 4.9);
});

await test('prescribing: interaction check + suggestions; nurses cannot prescribe', async () => {
  const meds = must(await alice.client.from('medications').select('id,name').in('name', ['Aspirin 75mg', 'Heparin 5000 IU']));
  const aspirin = meds.find((m) => m.name === 'Aspirin 75mg').id;
  const heparin = meds.find((m) => m.name === 'Heparin 5000 IU').id;
  must(await alice.client.from('prescriptions').insert({ organization_id: orgA, admission_id: admissionId, patient_id: patientId, medication_id: aspirin, dose: '75 mg', frequency: 'OD', quantity: 5 }));
  const ix = must(await alice.client.rpc('check_interactions', { p_patient: patientId, p_medication: heparin }));
  assert.equal(ix[0].severity, 'major');
  const sug = must(await alice.client.rpc('suggest_medications', { p_diagnosis: 'Severe sepsis' }));
  assert.ok(sug.length >= 1);
  const byNurse = await nina.client.from('prescriptions').insert({ organization_id: orgA, admission_id: admissionId, patient_id: patientId, medication_id: heparin, dose: '5000 IU', frequency: 'BD' });
  assert.ok(byNurse.error, 'nurse prescribing must be denied');
});

await test('labs: results complete the order', async () => {
  const test = must(await alice.client.from('lab_tests').select('id').eq('name', 'Serum Lactate').single());
  const ord = must(await alice.client.from('lab_orders').insert({ organization_id: orgA, patient_id: patientId, admission_id: admissionId, test_id: test.id, priority: 'stat' }).select('id').single());
  must(await alice.client.from('lab_results').insert({ order_id: ord.id, parameter: 'Lactate', value: '3.4', unit: 'mmol/L', is_abnormal: true }));
  const o = must(await alice.client.from('lab_orders').select('status').eq('id', ord.id).single());
  assert.equal(o.status, 'completed');
});

await test('patient portal: patient sees only their own chart', async () => {
  must(await alice.client.from('invitations').insert({ organization_id: orgA, email: paul.email, role: 'patient', patient_id: patientId }));
  must(await paul.client.rpc('accept_invitations'));
  const pts = must(await paul.client.from('patients').select('id'));
  assert.deepEqual(pts.map((p) => p.id), [patientId]);
  const vit = must(await paul.client.from('vitals').select('patient_id'));
  assert.ok(vit.length >= 2 && vit.every((v) => v.patient_id === patientId));
  const alerts = must(await paul.client.from('alerts').select('id'));
  assert.equal(alerts.length, 0);
  const stats = await paul.client.rpc('dashboard_stats', { p_org: orgA });
  assert.ok(stats.error);
});

await test('discharge frees the bed, closes alerts and drafts the invoice', async () => {
  const inv = must(await alice.client.rpc('discharge_patient', { p_admission: admissionId, p_summary: 'Improved on antibiotics' }));
  const bed = must(await alice.client.from('beds').select('status').eq('id', bedId).single());
  assert.equal(bed.status, 'cleaning');
  const open = must(await alice.client.from('alerts').select('id').eq('admission_id', admissionId).neq('status', 'resolved'));
  assert.equal(open.length, 0);
  const invoice = must(await alice.client.from('invoices').select('total,status,invoice_items(item_type)').eq('id', inv).single());
  assert.equal(invoice.status, 'draft');
  assert.ok(Number(invoice.total) > 0);
  const kinds = new Set(invoice.invoice_items.map((i) => i.item_type));
  assert.ok(kinds.has('room') && kinds.has('medication') && kinds.has('lab'));
  const draftForPatient = must(await paul.client.from('invoices').select('id'));
  assert.equal(draftForPatient.length, 0, 'patients only see issued bills');
});

await test('simulator tick writes one reading per active admission', async () => {
  const n = must(await nina.client.rpc('simulate_vitals_tick', { p_org: orgA }));
  assert.ok(n >= 20);
});

await test('last admin cannot be demoted; audit log is admin-only', async () => {
  const m = must(await alice.client.from('memberships').select('id').eq('organization_id', orgA).eq('user_id', alice.id).single());
  const demote = await alice.client.from('memberships').update({ role: 'doctor' }).eq('id', m.id);
  assert.ok(demote.error);
  const logs = must(await alice.client.from('audit_logs').select('id').eq('organization_id', orgA).limit(1));
  assert.equal(logs.length, 1);
  const nurseLogs = must(await nina.client.from('audit_logs').select('id').limit(1));
  assert.equal(nurseLogs.length, 0);
});

await test('anon key alone reads nothing', async () => {
  const c = createClient(url, anon, { auth: { persistSession: false }, db: { schema: 'intellicare' } });
  const r = await c.from('patients').select('id').limit(1);
  assert.ok(r.error || r.data.length === 0);
});

await test('shared sign-in: another app\'s user gets a profile only once they use IntelliCare', async () => {
  const other = await userClient('otherapp', 'mavira');
  const before = must(await admin.from('profiles').select('id').eq('id', other.id));
  assert.equal(before.length, 0);
  must(await other.client.rpc('accept_invitations'));
  const after = must(await admin.from('profiles').select('full_name').eq('id', other.id).single());
  assert.equal(after.full_name, 'otherapp');
  const org = must(await other.client.rpc('create_organization', { p_name: 'Other App Clinic' }));
  assert.ok(org);
});

await test('Data API serves the intellicare schema and its health check', async () => {
  const c = createClient(url, anon, { auth: { persistSession: false }, db: { schema: 'intellicare' } });
  assert.equal(must(await c.rpc('health')), 'ok');
  const pub = createClient(url, anon, { auth: { persistSession: false } });
  const r = await pub.from('patients').select('id').limit(1);
  assert.ok(r.error, 'nothing of IntelliCare should be in the public schema');
});

console.log(`\n${passed} passed${process.exitCode ? ', some failed' : ''}`);
