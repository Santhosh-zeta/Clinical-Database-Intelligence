import { Suspense } from 'react';
import { MedicationRounds } from './medication-rounds';

export const metadata = { title: 'Medication rounds' };

export default function MedicationsPage() {
  return (
    <Suspense>
      <MedicationRounds />
    </Suspense>
  );
}
