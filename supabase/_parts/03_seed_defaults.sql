-- ----------------------------------------------------------------------------
-- 5. Default data and first-run initialization
-- ----------------------------------------------------------------------------
-- Internal function. It is NOT executable by API roles. It never overwrites
-- existing rows: every insert is ON CONFLICT DO NOTHING or runs only when a
-- template has no items yet.
create or replace function public._seed_user_defaults(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day integer;
  v_template_id uuid;
  v_mock integer;
  v_analysis integer;
begin
  if p_user_id is null then
    raise exception 'user_id_required' using errcode = '22004';
  end if;

  select coalesce(default_mock_duration_minutes, 60), coalesce(default_analysis_minutes, 90)
    into v_mock, v_analysis
  from public.user_settings where user_id = p_user_id;
  if v_mock is null then
    v_mock := 60;
    v_analysis := 90;
  end if;

  -- Subjects
  insert into public.subjects (user_id, slug, name, short_name, color, sort_order) values
    (p_user_id, 'maths', 'Quantitative Aptitude', 'Maths', '#8B7CF6', 1),
    (p_user_id, 'calculation', 'Calculation', 'Calc', '#38BDF8', 2),
    (p_user_id, 'data_interpretation', 'Data Interpretation', 'DI', '#2DD4BF', 3),
    (p_user_id, 'reasoning', 'Reasoning', 'Reasoning', '#FBBF24', 4),
    (p_user_id, 'english', 'English', 'English', '#FB7185', 5),
    (p_user_id, 'general_awareness', 'General Awareness', 'GA', '#A78BFA', 6)
  on conflict (user_id, slug) do nothing;

  -- Topics. Reasoning is marked completed and English as learning to match the
  -- stated starting point. Maths, Calculation, DI and GA start fresh.
  insert into public.topics (user_id, subject_id, name, status, sort_order)
  select p_user_id, s.id, d.name, d.status::public.topic_status, d.ord
  from (values
    ('maths', 'Number System', 'not_started', 1),
    ('maths', 'Percentage', 'not_started', 2),
    ('maths', 'Ratio and Proportion', 'not_started', 3),
    ('maths', 'Average', 'not_started', 4),
    ('maths', 'Profit and Loss', 'not_started', 5),
    ('maths', 'Discount', 'not_started', 6),
    ('maths', 'Simple Interest', 'not_started', 7),
    ('maths', 'Compound Interest', 'not_started', 8),
    ('maths', 'Time and Work', 'not_started', 9),
    ('maths', 'Pipes and Cisterns', 'not_started', 10),
    ('maths', 'Time, Speed and Distance', 'not_started', 11),
    ('maths', 'Trains', 'not_started', 12),
    ('maths', 'Boats and Streams', 'not_started', 13),
    ('maths', 'Partnership', 'not_started', 14),
    ('maths', 'Ages', 'not_started', 15),
    ('maths', 'Mixture and Alligation', 'not_started', 16),
    ('maths', 'Mensuration', 'not_started', 17),
    ('maths', 'Probability', 'not_started', 18),
    ('maths', 'Permutation and Combination', 'not_started', 19),
    ('maths', 'Quadratic Equations', 'not_started', 20),
    ('maths', 'Number Series', 'not_started', 21),
    ('maths', 'Quantity Comparison', 'not_started', 22),
    ('reasoning', 'Puzzles', 'completed', 1),
    ('reasoning', 'Seating Arrangement', 'completed', 2),
    ('reasoning', 'Syllogism', 'completed', 3),
    ('reasoning', 'Inequality', 'completed', 4),
    ('reasoning', 'Blood Relations', 'completed', 5),
    ('reasoning', 'Direction and Distance', 'completed', 6),
    ('reasoning', 'Coding-Decoding', 'completed', 7),
    ('reasoning', 'Order and Ranking', 'completed', 8),
    ('reasoning', 'Alphanumeric Series', 'completed', 9),
    ('reasoning', 'Input-Output', 'completed', 10),
    ('reasoning', 'Data Sufficiency', 'completed', 11),
    ('reasoning', 'Logical Reasoning', 'completed', 12),
    ('english', 'Grammar', 'learning', 1),
    ('english', 'Vocabulary', 'learning', 2),
    ('english', 'Reading', 'learning', 3),
    ('english', 'Reading Comprehension Concepts', 'learning', 4),
    ('english', 'Error Detection Concepts', 'learning', 5),
    ('english', 'Sentence Improvement', 'learning', 6),
    ('english', 'Editorial Reading', 'learning', 7),
    ('english', 'Revision', 'learning', 8),
    ('data_interpretation', 'Table DI', 'not_started', 1),
    ('data_interpretation', 'Bar Graph DI', 'not_started', 2),
    ('data_interpretation', 'Line Graph DI', 'not_started', 3),
    ('data_interpretation', 'Pie Chart DI', 'not_started', 4),
    ('data_interpretation', 'Caselet DI', 'not_started', 5),
    ('data_interpretation', 'Mixed DI', 'not_started', 6),
    ('data_interpretation', 'Missing DI', 'not_started', 7),
    ('data_interpretation', 'Arithmetic DI', 'not_started', 8),
    ('calculation', 'Multiplication Tables 1-20', 'not_started', 1),
    ('calculation', 'Squares 1-40', 'not_started', 2),
    ('calculation', 'Cubes 1-30', 'not_started', 3),
    ('calculation', 'Square Roots', 'not_started', 4),
    ('calculation', 'Cube Roots', 'not_started', 5),
    ('calculation', 'Fraction to Percentage', 'not_started', 6),
    ('calculation', 'Percentage to Fraction', 'not_started', 7),
    ('calculation', 'Mental Multiplication', 'not_started', 8),
    ('calculation', 'Mental Division', 'not_started', 9),
    ('calculation', 'Addition and Subtraction', 'not_started', 10),
    ('calculation', 'Important Formulas', 'not_started', 11),
    ('calculation', 'Speed Mathematics', 'not_started', 12),
    ('general_awareness', 'Daily Current Affairs', 'not_started', 1),
    ('general_awareness', 'Banking Awareness', 'not_started', 2),
    ('general_awareness', 'Financial Awareness', 'not_started', 3),
    ('general_awareness', 'Economic Awareness', 'not_started', 4),
    ('general_awareness', 'RBI and Banking Updates', 'not_started', 5),
    ('general_awareness', 'Government Schemes', 'not_started', 6),
    ('general_awareness', 'Static GK', 'not_started', 7)
  ) as d(slug, name, status, ord)
  join public.subjects s on s.user_id = p_user_id and s.slug = d.slug
  on conflict (subject_id, name) do nothing;

  -- One editable template for each day of the week (0 = Sunday, 6 = Saturday).
  for v_day in 0..6 loop
    insert into public.timetable_templates (user_id, name, day_of_week, is_weekend, is_active)
    values (
      p_user_id,
      case v_day
        when 0 then 'Sunday' when 1 then 'Monday' when 2 then 'Tuesday'
        when 3 then 'Wednesday' when 4 then 'Thursday' when 5 then 'Friday'
        else 'Saturday'
      end,
      v_day,
      v_day in (0, 6),
      true
    )
    on conflict (user_id, day_of_week) do nothing;

    select id into v_template_id
    from public.timetable_templates
    where user_id = p_user_id and day_of_week = v_day;

    if not exists (
      select 1 from public.timetable_items where template_id = v_template_id
    ) then
      if v_day between 1 and 5 then
        insert into public.timetable_items
          (user_id, template_id, subject_id, activity_name, start_time, end_time, planned_minutes, sort_order, is_break, topic_key)
        values
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Calculation and formula practice', time '12:30', time '12:50', 20, 1, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Simplification and approximation', time '12:50', time '13:15', 25, 2, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'maths'), 'Maths concept learning', time '13:15', time '14:15', 60, 3, false, 'maths_focus'),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'maths'), 'Maths question practice', time '14:15', time '15:15', 60, 4, false, 'maths_focus'),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'data_interpretation'), 'Data Interpretation', time '15:15', time '16:00', 45, 5, false, null),
          (p_user_id, v_template_id, null, 'Walking break', time '16:00', time '16:30', 30, 6, true, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'reasoning'), 'Reasoning practice', time '16:30', time '17:30', 60, 7, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'english'), 'English learning', time '17:30', time '18:30', 60, 8, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'english'), 'Vocabulary and English revision', time '18:30', time '19:00', 30, 9, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'general_awareness'), 'General and Banking Awareness', time '19:00', time '20:00', 60, 10, false, null),
          (p_user_id, v_template_id, null, 'Daily revision', time '20:00', time '20:30', 30, 11, false, null);
      else
        -- Weekend: no weekday-only Maths, DI, English or GA sessions.
        insert into public.timetable_items
          (user_id, template_id, subject_id, activity_name, start_time, end_time, planned_minutes, sort_order, is_break, topic_key)
        values
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Calculation practice', time '12:30', time '12:50', 20, 1, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Simplification practice', time '12:50', time '13:15', 25, 2, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'reasoning'), 'Reasoning practice', time '13:15', time '14:15', 60, 3, false, null),
          (p_user_id, v_template_id, null, 'Full-length Guidely mock test', time '14:15', (time '14:15' + make_interval(mins => v_mock))::time, v_mock, 4, false, null),
          (p_user_id, v_template_id, null, 'Walking break (optional)', (time '14:15' + make_interval(mins => v_mock))::time, (time '14:15' + make_interval(mins => v_mock + 30))::time, 30, 5, true, null),
          (p_user_id, v_template_id, null, 'Detailed mock test analysis', (time '14:15' + make_interval(mins => v_mock + 30))::time, (time '14:15' + make_interval(mins => v_mock + 30 + v_analysis))::time, v_analysis, 6, false, null),
          (p_user_id, v_template_id, null, 'Wrong-question revision', (time '14:15' + make_interval(mins => v_mock + 30 + v_analysis))::time, (time '14:15' + make_interval(mins => v_mock + 90 + v_analysis))::time, 60, 7, false, null);
      end if;
    end if;
  end loop;
end;
$$;

-- Public RPC called after login (and on first load). Safe to call many times.
create or replace function public.initialize_user()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select email into v_email from auth.users where id = v_uid;

  insert into public.profiles (id, email)
  values (v_uid, v_email)
  on conflict (id) do update
    set email = coalesce(public.profiles.email, excluded.email);

  insert into public.user_settings (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  perform public._seed_user_defaults(v_uid);

  return jsonb_build_object('ok', true, 'user_id', v_uid);
end;
$$;

-- Auth trigger. Creates the profile, settings and first-run study data once.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  perform public._seed_user_defaults(new.id);
  return new;
end;
$$;
