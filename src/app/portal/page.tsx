import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalOverview } from './overview';

export const metadata: Metadata = { title: 'My health' };

export default function Page() {
  return (
    <Suspense>
      <PortalOverview />
    </Suspense>
  );
}
