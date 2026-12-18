\set ON_ERROR_STOP on
begin;
create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select current_setting('request.jwt.claim.sub', true)::uuid
$$;
grant usage on schema auth to authenticated;
insert into auth.users values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');
\ir ../supabase/migrations/20261218_workspace_documents.sql
grant select, insert, update on public.workspace_documents to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into public.workspace_documents (id, user_id, title)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', auth.uid(), 'Private');
update public.workspace_documents set title = 'Changed', version = 2 where version = 1;
do $$
begin
  if not exists(select from public.workspace_documents where title = 'Changed' and version = 2) then
    raise exception 'Owner write was not visible';
  end if;
end
$$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
begin
  if exists(select from public.workspace_documents) then raise exception 'Cross-user read'; end if;
  update public.workspace_documents set title = 'Forbidden';
  if found then raise exception 'Cross-user update'; end if;
  begin
    insert into public.workspace_documents (user_id, title)
      values ('11111111-1111-4111-8111-111111111111', 'Forbidden');
    raise exception 'Cross-user insert';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.workspace_documents (user_id, parent_id)
      values (auth.uid(), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    raise exception 'Cross-user parent';
  exception when foreign_key_violation then null;
  end;
end
$$;
rollback;
