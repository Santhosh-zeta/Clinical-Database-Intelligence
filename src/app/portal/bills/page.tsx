import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalBills } from './bills';

export const metadata: Metadata = { title: 'My bills' };

export default function Page() {
  return (
    <Suspense>
      <PortalBills />
    </Suspense>
  );
}
