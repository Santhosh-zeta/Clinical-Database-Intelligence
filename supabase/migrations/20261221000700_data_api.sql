-- Expose the intellicare schema to the Data API (PostgREST) and add a tiny health check.
-- The project can be shared with other apps, so the exposed-schema list is only ever
-- added to: existing entries (public, other apps' schemas) are kept as they are.

create or replace function intellicare.health()
returns text
language sql
stable
set search_path = ''
as $$ select 'ok'::text $$;
revoke execute on function intellicare.health() from public;
grant execute on function intellicare.health() to anon, authenticated, service_role;

do $$
declare
  current_list text;
  parts text[];
begin
  select regexp_replace(cfg, '^pgrst\.db_schemas=', '')
    into current_list
  from pg_db_role_setting s
  join pg_roles r on r.oid = s.setrole
  cross join lateral unnest(s.setconfig) cfg
  where r.rolname = 'authenticator' and s.setdatabase = 0 and cfg like 'pgrst.db_schemas=%';

  parts := coalesce(
    (select array_agg(trim(x)) from unnest(string_to_array(current_list, ',')) x where trim(x) <> ''),
    array['public', 'graphql_public']
  );
  if not ('intellicare' = any(parts)) then
    parts := array_append(parts, 'intellicare'::text);
  end if;

  execute format('alter role authenticator set pgrst.db_schemas = %L', array_to_string(parts, ', '));
  notify pgrst, 'reload config';
  notify pgrst, 'reload schema';
exception when insufficient_privilege then
  -- Local CLI stacks expose schemas through supabase/config.jsonc instead.
  raise notice 'Could not set pgrst.db_schemas (%). Add "intellicare" to the exposed schemas in the dashboard.', sqlerrm;
end
$$;
