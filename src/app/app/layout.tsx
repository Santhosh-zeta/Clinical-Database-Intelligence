import type { Metadata } from 'next';
import { AppGate } from '@/components/app/app-gate';
import { AppShell } from '@/components/app/app-shell';

export const metadata: Metadata = { title: { default: 'Overview', template: '%s · IntelliCare' } };

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppGate area="staff">
      <AppShell>{children}</AppShell>
    </AppGate>
  );
}
