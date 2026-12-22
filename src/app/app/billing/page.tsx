import { Suspense } from 'react';
import { BillingList } from './billing-list';

export const metadata = { title: 'Billing' };

export default function BillingPage() {
  return (
    <Suspense>
      <BillingList />
    </Suspense>
  );
}
