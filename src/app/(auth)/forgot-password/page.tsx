'use client';

import Link from 'next/link';
import { useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
      <p className="mt-1 text-sm text-muted-foreground">We&apos;ll email you a secure link to choose a new one.</p>
      {sent ? (
        <p className="mt-6 rounded-lg bg-success-soft px-4 py-3 text-sm text-success">If an account exists for that email, a reset link is on its way.</p>
      ) : (
        <form
          className="mt-6 grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setLoading(true);
            setError(null);
            const email = String(new FormData(e.currentTarget).get('email')).trim();
            const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
              redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
            });
            setLoading(false);
            if (error) setError(error.message);
            else setSent(true);
          }}
        >
          <Field label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" required autoComplete="email" />
          </Field>
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button type="submit" loading={loading}>Send reset link</Button>
        </form>
      )}
      <Link href="/login" className="mt-6 inline-block text-sm font-medium text-primary hover:underline">
        Back to sign in
      </Link>
    </div>
  );
}
