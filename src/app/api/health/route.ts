import { NextResponse, connection } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { DB_SCHEMA, SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from '@/lib/env';

/** Liveness check: confirms the app can reach its Supabase schema through the Data API. */
export async function GET() {
  await connection();
  if (!isSupabaseConfigured) return NextResponse.json({ ok: false, database: 'not configured' }, { status: 503 });
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
    db: { schema: DB_SCHEMA },
  });
  const { data, error } = await supabase.rpc('health');
  if (error || data !== 'ok') return NextResponse.json({ ok: false, database: 'unreachable' }, { status: 503 });
  return NextResponse.json({ ok: true, database: 'ok' });
}
