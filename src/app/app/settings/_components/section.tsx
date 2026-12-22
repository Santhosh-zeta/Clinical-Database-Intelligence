import { Lock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Two-column settings block: explanation on the left, controls on the right. */
export function SettingsSection({
  title,
  description,
  children,
  footer,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,18rem)_1fr] md:gap-10 md:p-6">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
          {description && <div className="mt-1 text-sm text-muted-foreground">{description}</div>}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
      {footer && <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border bg-muted/40 px-5 py-3 md:px-6">{footer}</div>}
    </Card>
  );
}

export function ReadOnlyNotice({ children = 'Only workspace admins can change these settings.' }: { children?: React.ReactNode }) {
  return (
    <p className="mr-auto flex items-center gap-1.5 text-xs text-muted-foreground">
      <Lock className="size-3.5" /> {children}
    </p>
  );
}
