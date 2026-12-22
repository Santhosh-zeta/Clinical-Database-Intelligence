import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Fleet } from './fleet';

export const metadata: Metadata = { title: 'Ambulances' };

export default function AmbulancesPage() {
  return (
    <Suspense>
      <Fleet />
    </Suspense>
  );
}
