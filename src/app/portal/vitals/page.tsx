import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalVitals } from './vitals';

export const metadata: Metadata = { title: 'My vitals' };

export default function Page() {
  return (
    <Suspense>
      <PortalVitals />
    </Suspense>
  );
}
