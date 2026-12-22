import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LiveMonitor } from './live-monitor';

export const metadata: Metadata = { title: 'Live monitor' };

export default function MonitorPage() {
  return (
    <Suspense>
      <LiveMonitor />
    </Suspense>
  );
}
