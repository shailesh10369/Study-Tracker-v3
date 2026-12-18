-- ============================================================================
-- BankPrep 2.0 · seed.sql
-- ============================================================================
-- Run this file AFTER supabase/schema.sql if you want to make sure every
-- existing account has its default study data.
--
-- HOW SEEDING WORKS IN BANKPREP 2.0
-- Defaults are per user, never global. There is no shared "demo" account and
-- no timetable that one user can change for another user.
--
--   * New sign-up  : the trigger public.handle_new_user() on auth.users calls
--                    public._seed_user_defaults(new.id).
--   * First login  : the app calls the idempotent public.initialize_user() RPC,
--                    which calls public._seed_user_defaults(auth.uid()).
--   * This file    : backfills existing auth users that do not have defaults yet
--                    (for example accounts created before the trigger existed).
--
-- Running this file repeatedly is safe. _seed_user_defaults() uses
-- "on conflict do nothing" for subjects, topics, timetable templates and
-- timetable items, and it never changes existing rows or history.
--
-- WHAT EACH USER RECEIVES ONCE
--   * 6 subjects: maths, calculation, data_interpretation, reasoning, english,
--     general_awareness (with starter topic lists).
--   * 7 timetable templates (one per weekday, Monday = 1 ... Sunday = 0):
--       Monday-Friday (11 items, 12:30-20:30 IST):
--         12:30 Calculation 20m, 12:50 Simplification 25m,
--         13:15 Maths concept 60m, 14:15 Maths practice 60m,
--         15:15 Data Interpretation 45m, 16:00 Walking break 30m (break),
--         16:30 Reasoning 60m, 17:30 English learning 60m,
--         18:30 Vocabulary / English revision 30m, 19:00 General Awareness 60m,
--         20:00 Daily revision 30m.
--       Saturday-Sunday (7 items):
--         Calculation 20m, Simplification 25m, Reasoning 60m,
--         Full Guidely mock 60m (configurable default), Walking break 30m
--         (break, optional), Mock analysis 90m (configurable default),
--         Wrong-question revision 60m.
--     Weekend templates do not include weekday-only sessions.
--   * user_settings row with the default timer, mock, reminder and theme
--     preferences (dark theme, Asia/Kolkata, week starts Monday).
--   * A timer_state row in the idle state.
--
-- Usage:
--   Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- ============================================================================

do $$
declare
  v_user record;
  v_seeded integer := 0;
begin
  for v_user in select id, email from auth.users loop
    perform public._seed_user_defaults(v_user.id);
    v_seeded := v_seeded + 1;
  end loop;
  raise notice 'BankPrep defaults verified for % account(s).', v_seeded;
end
$$;

-- Verification: one row per account with the counts of seeded defaults.
-- (SQL Editor may show only the last result set.)
select
  u.email,
  (select count(*) from public.subjects s where s.user_id = u.id) as subjects,
  (select count(*) from public.topics t where t.user_id = u.id) as topics,
  (select count(*) from public.timetable_templates tt where tt.user_id = u.id) as templates,
  (select count(*) from public.timetable_items ti where ti.user_id = u.id) as timetable_items
from auth.users u
order by u.created_at, u.email;
