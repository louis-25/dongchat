-- 운동 기록: 하루 1개(다시 저장하면 덮어씀). 쓰기는 save_workout_log만.
create table public.workout_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  log_date date not null,
  rpe text not null check (rpe in ('easy', 'moderate', 'hard', 'failed')),
  memo text check (memo is null or char_length(memo) between 1 and 500),
  wod_done boolean not null,
  wod_result text check (wod_result is null or char_length(wod_result) between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date),
  check (wod_done or wod_result is null)
);
create table public.workout_log_entries (
  id bigint generated always as identity primary key,
  log_id bigint not null references public.workout_logs (id) on delete cascade,
  movement_id bigint not null references public.movements (id),
  position int not null check (position >= 0),
  sets int check (sets > 0),
  reps int check (reps > 0),
  weight_kg numeric(5,1) check (weight_kg >= 0),
  duration_sec int check (duration_sec > 0),
  distance_m int check (distance_m > 0),
  calories int check (calories > 0),
  unique (log_id, position)
);
create index workout_log_entries_movement_id_idx on public.workout_log_entries (movement_id);

alter table public.workout_logs enable row level security;
alter table public.workout_log_entries enable row level security;
revoke all on table public.workout_logs, public.workout_log_entries from anon, authenticated;
grant select on table public.workout_logs, public.workout_log_entries to authenticated;
create policy workout_logs_select_own on public.workout_logs for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_session()));
create policy workout_log_entries_select_own on public.workout_log_entries for select to authenticated
  using ((select private.is_active_session())
         and exists (select 1 from public.workout_logs l where l.id = log_id and l.user_id = (select auth.uid())));

create or replace function public.save_workout_log(
  p_date date, p_rpe text, p_memo text, p_wod_done boolean, p_wod_result text, p_entries jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := private.kst_today();
  v_n int;
  v_log_id bigint;
  e jsonb;
  i int;
  v_measure text;
  v_sets int; v_reps int; v_weight numeric; v_dur int; v_dist int; v_cal int;
begin
  perform private.require_active_session();
  -- 프로필 확인이 가장 먼저(기록 전에)
  perform 1 from public.coach_profiles where user_id = v_uid;
  if not found then
    raise exception 'COACH_PROFILE_REQUIRED' using hint = '먼저 코칭 프로필을 입력해 주세요.';
  end if;

  if p_date is null or p_date not in (v_today, v_today - 1) then
    raise exception 'VALIDATION_FAILED' using hint = '오늘이나 어제만 기록할 수 있어요.';
  end if;
  if p_rpe is null or p_rpe not in ('easy', 'moderate', 'hard', 'failed') then
    raise exception 'VALIDATION_FAILED' using hint = '체감 강도를 골라 주세요.';
  end if;
  if p_memo is not null and char_length(p_memo) not between 1 and 500 then
    raise exception 'VALIDATION_FAILED' using hint = '메모는 1~500자여야 해요.';
  end if;
  if p_wod_done is null then
    raise exception 'VALIDATION_FAILED' using hint = '와드 여부를 알려 주세요.';
  end if;
  if p_wod_result is not null and (not p_wod_done or char_length(p_wod_result) not between 1 and 50) then
    raise exception 'VALIDATION_FAILED' using hint = '와드 결과는 와드를 했을 때 1~50자로 적어 주세요.';
  end if;
  if p_entries is null or jsonb_typeof(p_entries) <> 'array' then
    raise exception 'VALIDATION_FAILED' using hint = '동작 목록이 올바르지 않아요.';
  end if;
  v_n := jsonb_array_length(p_entries);
  if v_n > 20 then
    raise exception 'VALIDATION_FAILED' using hint = '동작은 20개까지 기록할 수 있어요.';
  end if;
  if v_n = 0 and not p_wod_done and p_memo is null then
    raise exception 'VALIDATION_FAILED' using hint = '동작, 와드, 메모 중 하나는 적어 주세요.';
  end if;

  -- 항목 검증(쓰기 전에 모두)
  for i in 0 .. v_n - 1 loop
    e := p_entries -> i;
    select measure into v_measure from public.movements
    where id = case when jsonb_typeof(e -> 'movementId') = 'number' then (e ->> 'movementId')::bigint end;
    if v_measure is null then
      raise exception 'VALIDATION_FAILED' using hint = '알 수 없는 동작이에요.';
    end if;
    begin
      v_sets := (e ->> 'sets')::int; v_reps := (e ->> 'reps')::int; v_weight := (e ->> 'weightKg')::numeric;
      v_dur := (e ->> 'durationSec')::int; v_dist := (e ->> 'distanceM')::int; v_cal := (e ->> 'calories')::int;
    exception when others then
      raise exception 'VALIDATION_FAILED' using hint = '숫자 형식이 올바르지 않아요.';
    end;
    if coalesce(v_sets, 1) <= 0 or coalesce(v_reps, 1) <= 0 or coalesce(v_weight, 0) < 0 or coalesce(v_weight, 0) > 9999.9
       or coalesce(v_dur, 1) <= 0 or coalesce(v_dist, 1) <= 0 or coalesce(v_cal, 1) <= 0 then
      raise exception 'VALIDATION_FAILED' using hint = '숫자는 0보다 커야 해요.';
    end if;
    if not (case v_measure
        when 'weight_reps' then v_reps is not null and v_weight is not null and v_dur is null and v_dist is null and v_cal is null
        when 'reps'        then v_reps is not null and v_weight is null and v_dur is null and v_dist is null and v_cal is null
        when 'time'        then v_dur is not null and v_reps is null and v_weight is null and v_dist is null and v_cal is null
        when 'distance'    then v_dist is not null and v_sets is null and v_reps is null and v_weight is null and v_cal is null
        when 'calories'    then v_cal is not null and v_sets is null and v_reps is null and v_weight is null and v_dist is null
      end) then
      raise exception 'VALIDATION_FAILED' using hint = '동작에 맞는 칸만 입력해 주세요.';
    end if;
  end loop;

  insert into public.workout_logs (user_id, log_date, rpe, memo, wod_done, wod_result)
  values (v_uid, p_date, p_rpe, p_memo, p_wod_done, p_wod_result)
  on conflict (user_id, log_date) do update
    set rpe = excluded.rpe, memo = excluded.memo, wod_done = excluded.wod_done,
        wod_result = excluded.wod_result, updated_at = now()
  returning id into v_log_id;
  delete from public.workout_log_entries where log_id = v_log_id;
  insert into public.workout_log_entries (log_id, movement_id, position, sets, reps, weight_kg, duration_sec, distance_m, calories)
  select v_log_id, (x.e ->> 'movementId')::bigint, (x.i - 1)::int,
         (x.e ->> 'sets')::int, (x.e ->> 'reps')::int, (x.e ->> 'weightKg')::numeric,
         (x.e ->> 'durationSec')::int, (x.e ->> 'distanceM')::int, (x.e ->> 'calories')::int
  from jsonb_array_elements(p_entries) with ordinality as x(e, i);

  return jsonb_build_object('logId', v_log_id,
                            'plan', private.enqueue_coach_request(v_uid, p_date + 1, 'log'));
end;
$$;
revoke execute on function public.save_workout_log(date, text, text, boolean, text, jsonb) from public, anon;
grant execute on function public.save_workout_log(date, text, text, boolean, text, jsonb) to authenticated;
