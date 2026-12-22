import { Suspense } from 'react';
import { InvoiceDetail } from './invoice-detail';

export const metadata = { title: 'Invoice' };

export default function InvoicePage() {
  return (
    <Suspense>
      <InvoiceDetail />
    </Suspense>
  );
}
