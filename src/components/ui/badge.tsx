import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-none whitespace-nowrap [&_svg]:size-3',
  {
    variants: {
      tone: {
        neutral: 'bg-muted text-muted-foreground border-border',
        primary: 'bg-primary-soft text-primary border-primary/20',
        success: 'bg-success-soft text-success border-success/20',
        warning: 'bg-warning-soft text-[color-mix(in_oklch,var(--warning)_75%,black)] dark:text-warning border-warning/25',
        danger: 'bg-danger-soft text-danger border-danger/20',
        info: 'bg-info-soft text-info border-info/20',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export function Badge({ className, tone, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export function Dot({ className }: { className?: string }) {
  return <span className={cn('inline-block size-1.5 rounded-full bg-current', className)} />;
}
