import { Suspense } from 'react';
import { Agenda } from './agenda';

export const metadata = { title: 'Appointments' };

export default function AppointmentsPage() {
  return (
    <Suspense>
      <Agenda />
    </Suspense>
  );
}
