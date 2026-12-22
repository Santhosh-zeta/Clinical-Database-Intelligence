/** Parameter rows pre-filled in the results form, by test name. Anything else gets one row named after the test. */
export type ResultRow = { parameter: string; value: string; unit: string; reference_range: string; is_abnormal: boolean };

const T = (parameter: string, unit: string, reference_range: string): ResultRow => ({ parameter, value: '', unit, reference_range, is_abnormal: false });

const TEMPLATES: Record<string, ResultRow[]> = {
  'complete blood count': [
    T('Haemoglobin', 'g/dL', '12.0 - 17.0'),
    T('WBC', '×10⁹/L', '4.0 - 11.0'),
    T('Platelets', '×10⁹/L', '150 - 400'),
    T('Haematocrit', '%', '36 - 50'),
    T('Neutrophils', '%', '40 - 75'),
  ],
  'basic metabolic panel': [
    T('Sodium', 'mmol/L', '135 - 145'),
    T('Potassium', 'mmol/L', '3.5 - 5.1'),
    T('Chloride', 'mmol/L', '98 - 107'),
    T('Bicarbonate', 'mmol/L', '22 - 29'),
    T('Urea', 'mg/dL', '15 - 40'),
    T('Creatinine', 'mg/dL', '0.6 - 1.2'),
    T('Glucose (random)', 'mg/dL', '70 - 140'),
  ],
  'liver function test': [
    T('Total bilirubin', 'mg/dL', '0.3 - 1.2'),
    T('ALT', 'U/L', '7 - 56'),
    T('AST', 'U/L', '10 - 40'),
    T('ALP', 'U/L', '44 - 147'),
    T('Albumin', 'g/dL', '3.5 - 5.0'),
  ],
  'lipid profile': [
    T('Total cholesterol', 'mg/dL', '< 200'),
    T('LDL cholesterol', 'mg/dL', '< 100'),
    T('HDL cholesterol', 'mg/dL', '> 40'),
    T('Triglycerides', 'mg/dL', '< 150'),
  ],
  'arterial blood gas': [
    T('pH', '', '7.35 - 7.45'),
    T('pCO₂', 'mmHg', '35 - 45'),
    T('pO₂', 'mmHg', '80 - 100'),
    T('HCO₃⁻', 'mmol/L', '22 - 26'),
    T('Base excess', 'mmol/L', '-2 - 2'),
  ],
  urinalysis: [
    T('pH', '', '4.5 - 8.0'),
    T('Specific gravity', '', '1.005 - 1.030'),
    T('Protein', '', 'Negative'),
    T('Glucose', '', 'Negative'),
    T('Leukocytes', '', 'Negative'),
    T('Nitrites', '', 'Negative'),
  ],
};

export function templateFor(test: { name: string; unit: string | null; reference_range: string | null } | null | undefined): ResultRow[] {
  if (!test) return [T('Result', '', '')];
  const rows = TEMPLATES[test.name.toLowerCase()];
  if (rows) return rows.map((r) => ({ ...r }));
  return [T(test.name, test.unit ?? '', test.reference_range ?? '')];
}

/**
 * Whether a value falls outside a reference range such as "3.5 - 5.1", "< 0.04", "> 40" or "Negative".
 * Returns null when the range can't be read, so the user decides.
 */
export function outOfRange(value: string, range: string): boolean | null {
  const v = value.trim();
  const r = range.trim();
  if (!v || !r) return null;
  const num = Number(v.replace(/,/g, ''));
  const between = r.match(/^(-?\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(-?\d+(?:\.\d+)?)/i);
  if (between && Number.isFinite(num)) return num < Number(between[1]) || num > Number(between[2]);
  const lt = r.match(/^<\s*=?\s*(-?\d+(?:\.\d+)?)/);
  if (lt && Number.isFinite(num)) return num >= Number(lt[1]);
  const gt = r.match(/^>\s*=?\s*(-?\d+(?:\.\d+)?)/);
  if (gt && Number.isFinite(num)) return num <= Number(gt[1]);
  if (/^(negative|nil|absent|no growth)$/i.test(r)) return !/^(negative|nil|absent|no growth|neg|-)$/i.test(v);
  return null;
}
