import { Suspense } from 'react';
import { LabsBoard } from './labs-board';

export const metadata = { title: 'Labs' };

export default function LabsPage() {
  return (
    <Suspense>
      <LabsBoard />
    </Suspense>
  );
}
