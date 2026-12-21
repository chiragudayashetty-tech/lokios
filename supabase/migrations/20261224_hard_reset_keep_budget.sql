-- HARD RESET (FRESH START) — BACKUPS FIRST, KEEPS ALL BUDGET & BUSINESS DATA 100% UNTOUCHED.
-- Run this once in Supabase Dashboard -> SQL Editor.
--
-- What is KEPT untouched:
--   - public.budget_logs
--   - public.business_expenses
--   - public.subscriptions
--   - public.savings_goals (if exists)
--
-- What is BACKED UP into schema backup_20261221, then CLEARED:
--   - habits, habit_logs, tasks, goals, milestones, xp_history, achievements,
--     journal_entries, work_logs, speaking_logs, screen_time_logs, sleep_logs,
--     daily_reviews, brain_dump_items, calendar_events, topic_notes, daily_checkins, focus_state
--   - profiles: backed up, then total_xp = 0, current_level = 1, current_streak = 0

create schema if not exists backup_20261221;

do $$
declare
  tbl text;
  tables_to_reset text[] := array[
    'habit_logs',
    'habits',
    'milestones',
    'tasks',
    'goals',
    'xp_history',
    'achievements',
    'journal_entries',
    'work_logs',
    'speaking_logs',
    'screen_time_logs',
    'sleep_logs',
    'daily_reviews',
    'brain_dump_items',
    'calendar_events',
    'topic_notes',
    'daily_checkins',
    'focus_state'
  ];
begin
  -- 1. Back up profiles snapshot first
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'profiles') then
    execute 'drop table if exists backup_20261221.profiles';
    execute 'create table backup_20261221.profiles as select * from public.profiles';
  end if;

  -- 2. Back up & clear each non-budget table that exists
  foreach tbl in array tables_to_reset loop
    if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = tbl) then
      execute format('drop table if exists backup_20261221.%I', tbl);
      execute format('create table backup_20261221.%I as select * from public.%I', tbl, tbl);
      execute format('delete from public.%I', tbl);
      raise notice 'Backed up and cleared public.%', tbl;
    end if;
  end loop;

  -- 3. Reset profile XP/level/streak to zero (keeps account, name, email, settings)
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'total_xp') then
    update public.profiles set total_xp = 0;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'current_level') then
    update public.profiles set current_level = 1;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'current_streak') then
    update public.profiles set current_streak = 0;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'streak_days') then
    update public.profiles set streak_days = 0;
  end if;
end $$;
