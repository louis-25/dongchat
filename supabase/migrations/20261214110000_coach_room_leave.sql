-- 교차 검토 반영(2026-12-14).
-- 1) 관리자 열람 판단을 fail-closed로: 방이 지워지면(회원이 코치 방을 나감) 남은 사진의 is_coach를 알 수 없다.
--    방이 있고 코치 방이 아닐 때만 연다. 지워진 일반 방에 남은 사진도 이제 관리자에게 닫힌다.
create or replace function private.admin_can_view_room(p_room_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin() and exists (select 1 from public.chat_rooms where id = p_room_id and not is_coach);
$$;

-- 2) 나가기의 잠금 순서를 coach_deliver와 같게(코칭 프로필 → 방). 코치 방이 지워지면 FK(on delete set null)가
--    coach_profiles를 갱신하는데, 방을 먼저 잠그면 프로필을 잡고 메시지를 넣으려는 coach_deliver와 교착한다.
create or replace function public.leave_room(p_room_id bigint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_active_session();
  if not private.is_room_member(p_room_id) then
    raise exception 'CHAT_FORBIDDEN' using hint = '참여 중인 방이 아닙니다.';
  end if;
  perform 1 from public.coach_profiles where coach_room_id = p_room_id for update;
  if (select is_group from public.chat_rooms where id = p_room_id) then
    perform private.add_system_message(p_room_id, private.display_name(auth.uid()) || '님이 나갔어요');
  end if;
  delete from public.chat_room_participants where room_id = p_room_id and user_id = auth.uid();
end;
$$;
revoke execute on function public.leave_room(bigint) from public, anon;
grant execute on function public.leave_room(bigint) to authenticated;
