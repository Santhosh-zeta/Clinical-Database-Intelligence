import { Moon, Sun, Sunset } from 'lucide-react';

export const SHIFT_META = {
  morning: { label: 'Morning', icon: Sun, tone: 'warning' },
  evening: { label: 'Evening', icon: Sunset, tone: 'primary' },
  night: { label: 'Night', icon: Moon, tone: 'info' },
} as const;

export type Shift = keyof typeof SHIFT_META;
