import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalLabs } from './labs';

export const metadata: Metadata = { title: 'My lab results' };

export default function Page() {
  return (
    <Suspense>
      <PortalLabs />
    </Suspense>
  );
}
