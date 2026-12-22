'use client';

import { useSettings } from '@/lib/queries';
import type { Row } from '@/lib/types';

/** The organization's billing currency (useSettings' row type is widened here until its typing is fixed). */
export function useCurrency() {
  const settings = useSettings().data as Row<'organization_settings'> | null | undefined;
  return settings?.currency ?? 'INR';
}
