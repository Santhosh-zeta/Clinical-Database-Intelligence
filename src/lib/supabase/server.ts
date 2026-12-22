import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from './database.types';
import { DB_SCHEMA, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';

/** Supabase client bound to the signed-in user's cookies (RLS applies). */
export async function getServerSupabase() {
  const cookieStore = await cookies();
  return createServerClient<Database, typeof DB_SCHEMA>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    db: { schema: DB_SCHEMA },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // called from a Server Component: the proxy refreshes the session instead
        }
      },
    },
  });
}
