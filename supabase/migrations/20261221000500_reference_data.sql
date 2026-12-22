-- IntelliCare — shared reference catalogs (organization_id is null => visible to every tenant).

insert into intellicare.medications (name, generic_name, category, form, unit_price) values
  ('Paracetamol 500mg', 'Acetaminophen', 'Analgesic', 'tablet', 2),
  ('Amoxicillin 500mg', 'Amoxicillin', 'Antibiotic', 'capsule', 8),
  ('Ceftriaxone 1g', 'Ceftriaxone', 'Antibiotic', 'injection', 95),
  ('Piperacillin-Tazobactam 4.5g', 'Piperacillin/Tazobactam', 'Antibiotic', 'injection', 420),
  ('Metoprolol 25mg', 'Metoprolol', 'Beta blocker', 'tablet', 4),
  ('Amlodipine 5mg', 'Amlodipine', 'Calcium channel blocker', 'tablet', 3),
  ('Aspirin 75mg', 'Acetylsalicylic acid', 'Antiplatelet', 'tablet', 1),
  ('Clopidogrel 75mg', 'Clopidogrel', 'Antiplatelet', 'tablet', 6),
  ('Heparin 5000 IU', 'Heparin', 'Anticoagulant', 'injection', 60),
  ('Enoxaparin 40mg', 'Enoxaparin', 'Anticoagulant', 'injection', 310),
  ('Atorvastatin 20mg', 'Atorvastatin', 'Statin', 'tablet', 7),
  ('Furosemide 40mg', 'Furosemide', 'Diuretic', 'tablet', 2),
  ('Metformin 500mg', 'Metformin', 'Antidiabetic', 'tablet', 2),
  ('Insulin Regular 100 IU/ml', 'Human insulin', 'Antidiabetic', 'injection', 150),
  ('Salbutamol Inhaler 100mcg', 'Albuterol', 'Bronchodilator', 'inhaler', 140),
  ('Ipratropium Nebule 500mcg', 'Ipratropium', 'Bronchodilator', 'nebule', 25),
  ('Omeprazole 20mg', 'Omeprazole', 'Proton pump inhibitor', 'capsule', 4),
  ('Ondansetron 4mg', 'Ondansetron', 'Antiemetic', 'injection', 18),
  ('Morphine 10mg', 'Morphine', 'Opioid analgesic', 'injection', 45),
  ('Dexamethasone 4mg', 'Dexamethasone', 'Corticosteroid', 'injection', 12),
  ('Normal Saline 0.9% 500ml', 'Sodium chloride', 'IV fluid', 'infusion', 35),
  ('Noradrenaline 4mg', 'Norepinephrine', 'Vasopressor', 'infusion', 260),
  ('Warfarin 5mg', 'Warfarin', 'Anticoagulant', 'tablet', 3),
  ('Ibuprofen 400mg', 'Ibuprofen', 'NSAID', 'tablet', 2),
  ('Levothyroxine 50mcg', 'Levothyroxine', 'Thyroid', 'tablet', 2);

-- drug_a < drug_b is enforced, so normalise each pair with least/greatest.
insert into intellicare.drug_interactions (drug_a, drug_b, severity, description)
select least(a.id, b.id), greatest(a.id, b.id), x.severity, x.description
from (values
  ('Aspirin 75mg', 'Heparin 5000 IU', 'major', 'Concurrent use markedly increases bleeding risk.'),
  ('Aspirin 75mg', 'Enoxaparin 40mg', 'major', 'Additive anticoagulant/antiplatelet effect; monitor for bleeding.'),
  ('Warfarin 5mg', 'Aspirin 75mg', 'major', 'Increased bleeding risk; avoid unless clearly indicated.'),
  ('Warfarin 5mg', 'Ibuprofen 400mg', 'major', 'NSAIDs potentiate warfarin and raise GI bleeding risk.'),
  ('Heparin 5000 IU', 'Enoxaparin 40mg', 'contraindicated', 'Duplicate anticoagulation.'),
  ('Clopidogrel 75mg', 'Omeprazole 20mg', 'moderate', 'Omeprazole may reduce the antiplatelet effect of clopidogrel.'),
  ('Furosemide 40mg', 'Amlodipine 5mg', 'moderate', 'May potentiate hypotension; monitor blood pressure.'),
  ('Insulin Regular 100 IU/ml', 'Dexamethasone 4mg', 'moderate', 'Corticosteroids raise blood glucose; insulin adjustment likely.'),
  ('Metoprolol 25mg', 'Salbutamol Inhaler 100mcg', 'moderate', 'Beta blockers can blunt bronchodilator response.'),
  ('Ibuprofen 400mg', 'Furosemide 40mg', 'moderate', 'NSAIDs reduce diuretic effect and may impair renal function.'),
  ('Morphine 10mg', 'Ondansetron 4mg', 'minor', 'Monitor QT interval in at-risk patients.')
) as x(a_name, b_name, severity, description)
join intellicare.medications a on a.name = x.a_name and a.organization_id is null
join intellicare.medications b on b.name = x.b_name and b.organization_id is null;

insert into intellicare.medication_suggestions (diagnosis_keyword, medication_id, dose, frequency, route, priority)
select x.kw, m.id, x.dose, x.freq, x.route, x.priority
from (values
  ('hypertension', 'Amlodipine 5mg', '5 mg', 'OD', 'oral', 1),
  ('hypertension', 'Metoprolol 25mg', '25 mg', 'BD', 'oral', 2),
  ('diabetes', 'Metformin 500mg', '500 mg', 'BD', 'oral', 1),
  ('diabetes', 'Insulin Regular 100 IU/ml', '6 IU', 'TDS before meals', 'SC', 2),
  ('pneumonia', 'Amoxicillin 500mg', '500 mg', 'TDS', 'oral', 1),
  ('pneumonia', 'Ceftriaxone 1g', '1 g', 'OD', 'IV', 2),
  ('sepsis', 'Piperacillin-Tazobactam 4.5g', '4.5 g', 'Q8H', 'IV', 1),
  ('sepsis', 'Normal Saline 0.9% 500ml', '500 ml bolus', 'STAT', 'IV', 1),
  ('chest pain', 'Aspirin 75mg', '300 mg', 'STAT', 'oral', 1),
  ('myocardial infarction', 'Aspirin 75mg', '300 mg', 'STAT then 75 mg OD', 'oral', 1),
  ('myocardial infarction', 'Clopidogrel 75mg', '300 mg', 'STAT then 75 mg OD', 'oral', 2),
  ('myocardial infarction', 'Atorvastatin 20mg', '80 mg', 'OD', 'oral', 3),
  ('fever', 'Paracetamol 500mg', '1 g', 'QDS', 'oral', 1),
  ('asthma', 'Salbutamol Inhaler 100mcg', '2 puffs', 'PRN', 'inhaled', 1),
  ('copd', 'Ipratropium Nebule 500mcg', '500 mcg', 'QDS', 'inhaled', 1),
  ('heart failure', 'Furosemide 40mg', '40 mg', 'OD', 'oral', 1),
  ('heart failure', 'Metoprolol 25mg', '12.5 mg', 'BD', 'oral', 2),
  ('nausea', 'Ondansetron 4mg', '4 mg', 'TDS PRN', 'IV', 1),
  ('gastritis', 'Omeprazole 20mg', '20 mg', 'OD', 'oral', 1),
  ('dvt prophylaxis', 'Enoxaparin 40mg', '40 mg', 'OD', 'SC', 1)
) as x(kw, med, dose, freq, route, priority)
join intellicare.medications m on m.name = x.med and m.organization_id is null;

insert into intellicare.lab_tests (name, category, unit, reference_range, price, turnaround_hours) values
  ('Complete Blood Count', 'Haematology', null, 'See parameters', 350, 4),
  ('Basic Metabolic Panel', 'Biochemistry', null, 'See parameters', 600, 6),
  ('Liver Function Test', 'Biochemistry', null, 'See parameters', 750, 8),
  ('Lipid Profile', 'Biochemistry', 'mg/dL', 'Total cholesterol < 200', 650, 12),
  ('HbA1c', 'Biochemistry', '%', '4.0 - 5.6', 550, 24),
  ('Troponin I', 'Cardiac', 'ng/mL', '< 0.04', 900, 2),
  ('BNP', 'Cardiac', 'pg/mL', '< 100', 1800, 6),
  ('C-Reactive Protein', 'Immunology', 'mg/L', '< 5', 450, 6),
  ('Procalcitonin', 'Immunology', 'ng/mL', '< 0.5', 1600, 6),
  ('Serum Lactate', 'Biochemistry', 'mmol/L', '0.5 - 2.2', 500, 1),
  ('Arterial Blood Gas', 'Critical care', null, 'pH 7.35 - 7.45', 1200, 1),
  ('Blood Culture', 'Microbiology', null, 'No growth', 1100, 72),
  ('Urinalysis', 'Pathology', null, 'See parameters', 200, 4),
  ('D-Dimer', 'Haematology', 'ng/mL FEU', '< 500', 1300, 4),
  ('Chest X-Ray', 'Radiology', null, 'Radiologist report', 600, 2),
  ('ECG', 'Cardiac', null, 'Cardiologist report', 300, 1);
