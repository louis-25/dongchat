-- 박스 단체방(1:N): 관리자가 단체방 하나를 지정하면 코치 봇이 들어가 주간 와드를 올린다.
create or replace function public.admin_get_coach_settings() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object('boxRoomId', box_room_id) from private.coach_settings);
end;
$$;

create or replace function public.admin_set_box_room(p_room_id bigint) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_bot uuid;
  v_old bigint;
begin
  perform private.require_admin();
  select coach_bot_id, box_room_id into v_bot, v_old from private.coach_settings for update;
  if p_room_id is not distinct from v_old then return; end if;
  if p_room_id is not null and not exists (
    select 1 from public.chat_rooms where id = p_room_id and is_group and not is_coach
  ) then
    raise exception 'VALIDATION_FAILED' using hint = '일반 단체방만 지정할 수 있어요.';
  end if;
  if v_old is not null then
    delete from public.chat_room_participants where room_id = v_old and user_id = v_bot;
    if found then
      perform private.add_system_message(v_old, private.display_name(v_bot) || '님이 나갔어요');
    end if;
  end if;
  update private.coach_settings set box_room_id = p_room_id;
  if p_room_id is not null then
    insert into public.chat_room_participants (room_id, user_id) values (p_room_id, v_bot) on conflict do nothing;
    if found then
      perform private.add_system_message(p_room_id, private.display_name(v_bot) || '님이 들어왔어요');
    end if;
  end if;
end;
$$;

create or replace function public.admin_post_week_to_box_room(p_week_start date) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_bot uuid;
  v_room bigint;
  v_days text;
begin
  perform private.require_admin();
  if p_week_start is null or extract(isodow from p_week_start) <> 1 then
    raise exception 'VALIDATION_FAILED' using hint = '주는 월요일부터 시작해요.';
  end if;
  select coach_bot_id, box_room_id into v_bot, v_room from private.coach_settings;
  if v_room is null or not exists (
    select 1 from public.chat_rooms where id = v_room and is_group and not is_coach
  ) then
    raise exception 'VALIDATION_FAILED' using hint = '박스 단체방을 먼저 지정해 주세요.';
  end if;
  insert into public.chat_room_participants (room_id, user_id) values (v_room, v_bot) on conflict do nothing;
  select string_agg(
           (array['월','화','수','목','금','토','일'])[i + 1] || ' ' ||
           coalesce(case when w.is_rest then '휴식' else w.title end, '(미정)'),
           ' · ' order by i)
    into v_days
    from generate_series(0, 6) i
    left join public.wods w on w.wod_date = p_week_start + i;
  insert into public.messages (room_id, sender_id, content, kind) values (
    v_room, v_bot,
    '이번 주 와드예요 (' || to_char(p_week_start, 'MM/DD') || '~' || to_char(p_week_start + 6, 'MM/DD') || E')\n'
      || v_days || E'\n운동 탭에 기록하면 제가 개인 계획을 보내드려요.',
    'user');
end;
$$;

revoke execute on function public.admin_get_coach_settings(), public.admin_set_box_room(bigint), public.admin_post_week_to_box_room(date) from public, anon;
grant execute on function public.admin_get_coach_settings(), public.admin_set_box_room(bigint), public.admin_post_week_to_box_room(date) to authenticated;
