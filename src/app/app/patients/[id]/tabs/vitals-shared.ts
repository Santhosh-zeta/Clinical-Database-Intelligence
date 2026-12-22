export type VitalKey = 'heart_rate' | 'systolic_bp' | 'spo2' | 'temperature' | 'respiratory_rate' | 'blood_glucose';

export const VITALS: { key: VitalKey; label: string; short: string; unit: string; color: string; normal: [number, number] }[] = [
  { key: 'heart_rate', label: 'Heart rate', short: 'HR', unit: 'bpm', color: 'var(--chart-4)', normal: [51, 90] },
  { key: 'systolic_bp', label: 'Systolic BP', short: 'BP', unit: 'mmHg', color: 'var(--chart-2)', normal: [111, 219] },
  { key: 'spo2', label: 'SpO₂', short: 'SpO₂', unit: '%', color: 'var(--chart-1)', normal: [96, 100] },
  { key: 'temperature', label: 'Temperature', short: 'Temp', unit: '°C', color: 'var(--chart-3)', normal: [36.1, 38] },
  { key: 'respiratory_rate', label: 'Respiratory rate', short: 'RR', unit: '/min', color: 'var(--chart-5)', normal: [12, 20] },
  { key: 'blood_glucose', label: 'Blood glucose', short: 'Glu', unit: 'mg/dL', color: 'var(--info)', normal: [70, 180] },
];

export function outOfRange(key: VitalKey, value: number | string | null | undefined) {
  if (value == null) return false;
  const def = VITALS.find((v) => v.key === key)!;
  const n = Number(value);
  return n < def.normal[0] || n > def.normal[1];
}

export const chartTooltip = {
  background: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  fontSize: 12,
  color: 'var(--foreground)',
};
