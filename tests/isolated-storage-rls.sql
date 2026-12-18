begin;
create role authenticated nologin;
create schema auth;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$
  select string_to_array($1, '/')
$$;
create function auth.uid() returns uuid language sql stable as $$
  select current_setting('request.jwt.claim.sub', true)::uuid
$$;
grant usage on schema auth, storage to authenticated;
grant select, insert on storage.objects to authenticated;
\ir ../supabase/migrations/20261220_workspace_attachments.sql
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into storage.objects values ('workspace-attachments', '11111111-1111-4111-8111-111111111111/doc/fixture');
do $$ begin
  if (select count(*) from storage.objects) <> 1 then raise exception 'Owner could not read attachment'; end if;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  if exists(select from storage.objects) then raise exception 'Cross-user read'; end if;
  begin
    insert into storage.objects values ('workspace-attachments', '11111111-1111-4111-8111-111111111111/doc/forbidden');
    raise exception 'Cross-user upload';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
