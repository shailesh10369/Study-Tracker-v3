-- ----------------------------------------------------------------------------
-- 9. Mock tests (atomic save of a test and all of its sections)
-- ----------------------------------------------------------------------------
create or replace function public.save_mock_test(
  p_mock jsonb,
  p_sections jsonb,
  p_mock_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_mock public.mock_tests%rowtype;
  v_section jsonb;
  v_ord integer := 0;
  v_score numeric;
  v_mpc numeric;
  v_neg numeric;
  v_attempted integer;
  v_correct integer;
  v_incorrect integer;
  v_total integer;
  v_time numeric;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_mock is null or jsonb_typeof(p_mock) <> 'object' then
    raise exception 'mock_payload_required' using errcode = '22004';
  end if;

  if nullif(btrim(coalesce(p_mock ->> 'name', '')), '') is null then
    raise exception 'mock_name_required' using errcode = '22004';
  end if;
  if nullif(btrim(coalesce(p_mock ->> 'exam_type', '')), '') is null then
    raise exception 'exam_type_required' using errcode = '22004';
  end if;
  if coalesce(p_mock ->> 'stage', '') not in ('prelims', 'mains') then
    raise exception 'invalid_stage' using errcode = '22023';
  end if;
  if (p_mock ->> 'max_marks')::numeric <= 0 then
    raise exception 'max_marks_must_be_positive' using errcode = '22023';
  end if;
  if p_mock ->> 'total_score' is null or p_mock ->> 'total_score' = '' then
    raise exception 'total_score_required' using errcode = '22004';
  end if;

  begin
    if p_mock_id is null then
      insert into public.mock_tests (
        user_id, test_date, name, exam_type, stage, platform, total_score, max_marks,
        duration_minutes, percentile, rank, cutoff, analysis_checklist, mistake_notes
      )
      values (
        v_uid,
        coalesce(nullif(p_mock ->> 'test_date', '')::date, (now() at time zone 'Asia/Kolkata')::date),
        btrim(p_mock ->> 'name'),
        btrim(p_mock ->> 'exam_type'),
        p_mock ->> 'stage',
        coalesce(nullif(btrim(coalesce(p_mock ->> 'platform', '')), ''), 'Guidely'),
        (p_mock ->> 'total_score')::numeric,
        (p_mock ->> 'max_marks')::numeric,
        (p_mock ->> 'duration_minutes')::integer,
        nullif(p_mock ->> 'percentile', '')::numeric,
        nullif(p_mock ->> 'rank', '')::integer,
        nullif(p_mock ->> 'cutoff', '')::numeric,
        coalesce(p_mock -> 'analysis_checklist', '{}'::jsonb),
        nullif(btrim(coalesce(p_mock ->> 'mistake_notes', '')), '')
      )
      returning * into v_mock;
    else
      update public.mock_tests
      set test_date = coalesce(nullif(p_mock ->> 'test_date', '')::date, test_date),
          name = btrim(p_mock ->> 'name'),
          exam_type = btrim(p_mock ->> 'exam_type'),
          stage = p_mock ->> 'stage',
          platform = coalesce(nullif(btrim(coalesce(p_mock ->> 'platform', '')), ''), 'Guidely'),
          total_score = (p_mock ->> 'total_score')::numeric,
          max_marks = (p_mock ->> 'max_marks')::numeric,
          duration_minutes = (p_mock ->> 'duration_minutes')::integer,
          percentile = nullif(p_mock ->> 'percentile', '')::numeric,
          rank = nullif(p_mock ->> 'rank', '')::integer,
          cutoff = nullif(p_mock ->> 'cutoff', '')::numeric,
          analysis_checklist = coalesce(p_mock -> 'analysis_checklist', '{}'::jsonb),
          mistake_notes = nullif(btrim(coalesce(p_mock ->> 'mistake_notes', '')), ''),
          updated_at = now()
      where id = p_mock_id and user_id = v_uid
      returning * into v_mock;
      if not found then
        raise exception 'mock_not_found' using errcode = 'P0002';
      end if;
    end if;
  exception when unique_violation then
    raise exception 'duplicate_mock'
      using errcode = '23505',
            hint = 'A mock with the same name and date already exists.';
  end;

  delete from public.mock_sections
  where mock_test_id = v_mock.id and user_id = v_uid;

  for v_section in
    select value from jsonb_array_elements(coalesce(p_sections, '[]'::jsonb))
  loop
    v_ord := v_ord + 1;
    if nullif(btrim(coalesce(v_section ->> 'name', '')), '') is null then
      raise exception 'section_name_required' using errcode = '22004';
    end if;

    v_total := coalesce(nullif(v_section ->> 'total_questions', '')::integer, 0);
    v_attempted := coalesce(nullif(v_section ->> 'attempted_questions', '')::integer, 0);
    v_correct := coalesce(nullif(v_section ->> 'correct_answers', '')::integer, 0);
    v_incorrect := coalesce(nullif(v_section ->> 'incorrect_answers', '')::integer, 0);
    v_mpc := coalesce(nullif(v_section ->> 'marks_per_correct', '')::numeric, 1);
    v_neg := coalesce(nullif(v_section ->> 'negative_marking', '')::numeric, 0.25);
    v_time := nullif(v_section ->> 'time_minutes', '')::numeric;

    if v_total < 0 or v_attempted < 0 or v_correct < 0 or v_incorrect < 0 then
      raise exception 'section_counts_negative' using errcode = '22003';
    end if;
    if v_attempted > v_total then
      raise exception 'attempted_exceeds_total' using errcode = '23514';
    end if;
    if v_correct + v_incorrect <> v_attempted then
      raise exception 'correct_plus_incorrect_must_equal_attempted' using errcode = '23514';
    end if;

    v_score := nullif(v_section ->> 'score', '')::numeric;
    if v_score is null then
      v_score := round(v_correct * v_mpc - v_incorrect * v_neg, 2);
    end if;

    insert into public.mock_sections (
      user_id, mock_test_id, name, sort_order, max_marks, score,
      total_questions, attempted_questions, correct_answers, incorrect_answers,
      time_minutes, marks_per_correct, negative_marking
    )
    values (
      v_uid, v_mock.id, btrim(v_section ->> 'name'), v_ord,
      nullif(v_section ->> 'max_marks', '')::numeric, v_score,
      v_total, v_attempted, v_correct, v_incorrect,
      v_time, v_mpc, v_neg
    );
  end loop;

  return jsonb_build_object('id', v_mock.id);
end;
$$;
