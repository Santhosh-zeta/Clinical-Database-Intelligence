import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Team } from './team';

export const metadata: Metadata = { title: 'Team' };

export default function TeamPage() {
  return (
    <Suspense>
      <Team />
    </Suspense>
  );
}
