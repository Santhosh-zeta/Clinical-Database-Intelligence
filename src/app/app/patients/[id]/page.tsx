import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PatientChart } from './patient-chart';

export const metadata: Metadata = { title: 'Patient chart' };

export default function PatientPage() {
  return (
    <Suspense>
      <PatientChart />
    </Suspense>
  );
}
