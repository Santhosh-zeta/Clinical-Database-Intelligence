import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BedBoard } from './bed-board';

export const metadata: Metadata = { title: 'Beds & wards' };

export default function BedsPage() {
  return (
    <Suspense>
      <BedBoard />
    </Suspense>
  );
}
