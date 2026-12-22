'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { DB_SCHEMA, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';

let client: Supabase | undefined;

export function getSupabase() {
  if (!client) client = createBrowserClient<Database, typeof DB_SCHEMA>(SUPABASE_URL, SUPABASE_ANON_KEY, {
      db: { schema: DB_SCHEMA },
    });
  return client;
}

export type Supabase = SupabaseClient<Database, typeof DB_SCHEMA>;
