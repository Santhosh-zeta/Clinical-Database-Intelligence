import { Suspense } from 'react';
import { ConsultsBoard } from './consults-board';

export const metadata = { title: 'Consults' };

export default function ConsultsPage() {
  return (
    <Suspense>
      <ConsultsBoard />
    </Suspense>
  );
}
