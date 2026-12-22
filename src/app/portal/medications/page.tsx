import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalMedications } from './medications';

export const metadata: Metadata = { title: 'My medications' };

export default function Page() {
  return (
    <Suspense>
      <PortalMedications />
    </Suspense>
  );
}
