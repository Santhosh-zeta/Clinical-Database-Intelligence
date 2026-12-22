import { Suspense } from 'react';
import { HandoversFeed } from './handovers-feed';

export const metadata = { title: 'Shift handover' };

export default function HandoversPage() {
  return (
    <Suspense>
      <HandoversFeed />
    </Suspense>
  );
}
