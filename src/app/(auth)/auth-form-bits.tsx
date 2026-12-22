'use client';

import { useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { isSupabaseConfigured } from '@/lib/env';

export function GoogleButton({ next }: { next?: string }) {
  const [loading, setLoading] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      className="w-full"
      loading={loading}
      onClick={async () => {
        setLoading(true);
        const redirectTo = `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ''}`;
        const { error } = await getSupabase().auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
        if (error) setLoading(false);
      }}
    >
      <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
        <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
      </svg>
      Continue with Google
    </Button>
  );
}

export function Divider() {
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function NotConfigured() {
  if (isSupabaseConfigured) return null;
  return (
    <div className="mb-5 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm">
      Supabase isn&apos;t configured yet. Set <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
      <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> (see <code className="font-mono text-xs">.env.example</code>).
    </div>
  );
}
