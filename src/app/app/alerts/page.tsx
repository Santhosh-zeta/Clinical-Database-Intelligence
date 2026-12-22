import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AlertsCentre } from './alerts-centre';

export const metadata: Metadata = { title: 'Alerts' };

export default function AlertsPage() {
  return (
    <Suspense>
      <AlertsCentre />
    </Suspense>
  );
}
