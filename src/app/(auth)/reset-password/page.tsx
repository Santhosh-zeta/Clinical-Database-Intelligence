'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { getSupabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
      <form
        className="mt-6 grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const password = String(f.get('password'));
          if (password.length < 8) return setError('Use at least 8 characters.');
          if (password !== String(f.get('confirm'))) return setError('Passwords do not match.');
          setLoading(true);
          const { error } = await getSupabase().auth.updateUser({ password });
          setLoading(false);
          if (error) return setError(error.message);
          toast.success('Password updated');
          router.replace('/app');
        }}
      >
        <Field label="New password" htmlFor="password">
          <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
        </Field>
        <Field label="Confirm password" htmlFor="confirm">
          <Input id="confirm" name="confirm" type="password" required autoComplete="new-password" />
        </Field>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" loading={loading}>Update password</Button>
      </form>
    </div>
  );
}
