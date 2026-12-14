-- admin_set_box_room: Supabase PostgREST는 WHERE 없는 UPDATE를 막는다(safeupdate). 같은 정의에 where true만 추가.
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
  update private.coach_settings set box_room_id = p_room_id where true;
  if p_room_id is not null then
    insert into public.chat_room_participants (room_id, user_id) values (p_room_id, v_bot) on conflict do nothing;
    if found then
      perform private.add_system_message(p_room_id, private.display_name(v_bot) || '님이 들어왔어요');
    end if;
  end if;
end;
$$;

revoke execute on function public.admin_set_box_room(bigint) from public, anon;
grant execute on function public.admin_set_box_room(bigint) to authenticated;
