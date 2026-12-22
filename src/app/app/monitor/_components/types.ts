import type { useActiveAdmissions } from '@/lib/queries';

export type MonitorAdmission = NonNullable<ReturnType<typeof useActiveAdmissions>['data']>[number];
