-- Run once in a new Supabase project's SQL Editor. Keep the returned password private.
begin;
create schema ans2sans;
revoke all on schema ans2sans from public;
create table ans2sans.documents (
  collection text not null,
  id text not null,
  payload jsonb not null,
  primary key (collection, id)
);
alter table ans2sans.documents enable row level security;
create role ans2sans_app login;
grant usage on schema ans2sans to ans2sans_app;
grant select,insert,update,delete on ans2sans.documents to ans2sans_app;
create policy server_access on ans2sans.documents
  for all to ans2sans_app using (true) with check (true);
commit;
create or replace function pg_temp.set_app_password() returns text language plpgsql as $$
declare
  pw text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  execute format('alter role ans2sans_app password %L',pw);
  return pw;
end $$;
select pg_temp.set_app_password() as app_password;
