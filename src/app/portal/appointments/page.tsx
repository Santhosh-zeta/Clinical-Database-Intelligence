import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalAppointments } from './appointments';

export const metadata: Metadata = { title: 'My appointments' };

export default function Page() {
  return (
    <Suspense>
      <PortalAppointments />
    </Suspense>
  );
}
