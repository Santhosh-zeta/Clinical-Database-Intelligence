import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { differenceInYears, format, formatDistanceToNowStrict, isToday, isYesterday } from 'date-fns';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name?: string | null) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function age(dob?: string | null) {
  if (!dob) return null;
  return differenceInYears(new Date(), new Date(dob));
}

export function fmtDate(value?: string | Date | null, pattern = 'dd MMM yyyy') {
  if (!value) return '—';
  return format(new Date(value), pattern);
}

export function fmtDateTime(value?: string | Date | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (isToday(d)) return `Today, ${format(d, 'HH:mm')}`;
  if (isYesterday(d)) return `Yesterday, ${format(d, 'HH:mm')}`;
  return format(d, 'dd MMM, HH:mm');
}

export function timeAgo(value?: string | Date | null) {
  if (!value) return '—';
  return formatDistanceToNowStrict(new Date(value), { addSuffix: true });
}

export function fmtMoney(value: number | string | null | undefined, currency = 'INR') {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);
}

export function titleCase(value?: string | null) {
  if (!value) return '';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function errorMessage(err: unknown) {
  if (!err) return 'Something went wrong';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && 'message' in err) return String((err as { message: unknown }).message);
  return 'Something went wrong';
}
