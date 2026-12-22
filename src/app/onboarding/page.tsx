import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Onboarding } from './onboarding';

export const metadata: Metadata = { title: 'Set up your workspace' };

export default function OnboardingPage() {
  return (
    <Suspense>
      <Onboarding />
    </Suspense>
  );
}
