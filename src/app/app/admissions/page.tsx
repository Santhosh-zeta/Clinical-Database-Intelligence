import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Census } from './census';

export const metadata: Metadata = { title: 'Census' };

export default function AdmissionsPage() {
  return (
    <Suspense>
      <Census />
    </Suspense>
  );
}
