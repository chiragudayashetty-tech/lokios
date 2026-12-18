-- Additive LokiOS 2 workspace. Existing records and tables are untouched.
create table if not exists public.workspace_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  parent_id uuid,
  title text not null default 'Untitled',
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  version integer not null default 1,
  is_favorite boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, parent_id) references public.workspace_documents(user_id, id)
);
create index if not exists workspace_documents_owner_parent on public.workspace_documents(user_id, parent_id);
alter table public.workspace_documents enable row level security;
create policy "workspace_select_own" on public.workspace_documents for select to authenticated using (auth.uid() = user_id);
create policy "workspace_insert_own" on public.workspace_documents for insert to authenticated with check (auth.uid() = user_id);
create policy "workspace_update_own" on public.workspace_documents for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- Intentionally no delete policy: archive is recoverable.
