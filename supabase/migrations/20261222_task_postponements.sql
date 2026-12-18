alter table public.tasks add column if not exists postponement_count integer not null default 0
  check (postponement_count >= 0);
