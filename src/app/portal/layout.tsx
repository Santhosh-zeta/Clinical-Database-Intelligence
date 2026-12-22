import type { Metadata } from 'next';
import { AppGate } from '@/components/app/app-gate';
import { PortalShell } from './_components/portal-shell';

export const metadata: Metadata = { title: { default: 'My health', template: '%s · IntelliCare' } };

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppGate area="portal">
      <PortalShell>{children}</PortalShell>
    </AppGate>
  );
}
