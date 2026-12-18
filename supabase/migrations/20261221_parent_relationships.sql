alter table public.goals add column if not exists parent_goal_id uuid
  references public.goals(id) on delete set null;
create index if not exists goals_parent_goal_idx on public.goals(parent_goal_id);

-- Serialize moves per account and validate the complete ancestry.
create function public.validate_lokios_parent() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ancestor uuid;
  owner_id uuid;
  seen uuid[] := array[new.id];
begin
  if tg_table_name = 'goals' then ancestor := new.parent_goal_id;
  else ancestor := new.parent_id;
  end if;
  if ancestor is null then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(tg_table_name || ':' || new.user_id::text, 0));
  while ancestor is not null loop
    if ancestor = any(seen) then
      raise exception 'Circular parent relationship' using errcode = '23514';
    end if;
    seen := array_append(seen, ancestor);
    if tg_table_name = 'goals' then
      select user_id, parent_goal_id into owner_id, ancestor from public.goals where id = ancestor;
    else
      select user_id, parent_id into owner_id, ancestor from public.workspace_documents where id = ancestor;
    end if;
    if owner_id is distinct from new.user_id then
      raise exception 'Parent must belong to the same account' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.validate_lokios_parent() from public;
create trigger goals_validate_parent before insert or update of parent_goal_id, user_id
  on public.goals for each row execute function public.validate_lokios_parent();
create trigger workspace_validate_parent before insert or update of parent_id, user_id
  on public.workspace_documents for each row execute function public.validate_lokios_parent();
