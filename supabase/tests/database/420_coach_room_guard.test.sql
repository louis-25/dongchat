-- 코치 방은 일반 채팅방(chat_rooms.is_coach)이라 방을 다루는 함수마다 막아야 한다.
-- 방 id(p_room_id)를 받는 public 함수가 생기면 첫 테스트가 실패한다 → 코치 방에서 허용할지 거절할지 정해 아래에 넣는다.
begin;
select plan(12);

select tests.create_user('cg_admin@test.com', '{"username":"cg_admin"}');
select tests.create_user('cg_other@test.com', '{"username":"cg_other"}');
insert into private.user_roles values (tests.uid('cg_admin@test.com'), 'ADMIN');

-- 예외의 "코드: 힌트"(성공하면 null). 거절 이유까지 보려고 throws_ok 대신 쓴다.
create function tests.error_of(p_sql text) returns text language plpgsql as $$
declare v_hint text;
begin
  execute p_sql;
  return null;
exception when others then
  get stacked diagnostics v_hint = pg_exception_hint;
  return sqlerrm || ': ' || coalesce(v_hint, '');
end;
$$;
grant execute on function tests.error_of(text) to authenticated;

select is(
  array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and 'p_room_id' = any (p.proargnames) order by 1),
  array['admin_create_webhook', 'admin_set_box_room', 'create_poll', 'create_webhook', 'invite_to_room', 'kick_member',
        'leave_room', 'mark_read', 'search_messages', 'set_room_muted', 'set_room_notice'],
  '방 id를 받는 함수가 모두 분류돼 있다(새 함수는 이 파일에 추가)');

select set_config('tests.bot', (select coach_bot_id::text from private.coach_settings), true);

-- 관리자이자 코치 방 주인(관리자 전용 함수까지 같은 사람으로 확인)
select tests.login_as(tests.uid('cg_admin@test.com'));
select set_config('tests.room', public.upsert_coach_profile('beginner', 'strength', '{}', null, null, 3)::text, true);

-- 거절
select is(tests.error_of(format('select public.invite_to_room(%s, array[%L])', current_setting('tests.room'), 'cg_other')),
          'VALIDATION_FAILED: AI 코치 방에서는 할 수 없어요.', 'invite_to_room 거절');
select is(tests.error_of(format('select public.kick_member(%s, %L)', current_setting('tests.room'), current_setting('tests.bot'))),
          'VALIDATION_FAILED: AI 코치 방에서는 할 수 없어요.', 'kick_member 거절');
select is(tests.error_of(format('select public.set_room_notice(%s, null)', current_setting('tests.room'))),
          'VALIDATION_FAILED: AI 코치 방에서는 할 수 없어요.', 'set_room_notice 거절');
select is(tests.error_of(format('select public.create_poll(%s, %L, array[%L, %L], false, false, false, null)', current_setting('tests.room'), '질문', 'a', 'b')),
          'VALIDATION_FAILED: AI 코치 방에서는 할 수 없어요.', 'create_poll 거절');
select is(tests.error_of(format('select public.create_webhook(%L, %s)', '알림', current_setting('tests.room'))),
          'permission denied for function create_webhook: ', 'create_webhook은 직접 호출 불가');
select is(tests.error_of(format('select public.admin_create_webhook(%L, %s)', '알림', current_setting('tests.room'))),
          'VALIDATION_FAILED: AI 코치 방에서는 할 수 없어요.', 'admin_create_webhook 거절');
select is(tests.error_of(format('select public.admin_set_box_room(%s)', current_setting('tests.room'))),
          'VALIDATION_FAILED: 일반 단체방만 지정할 수 있어요.', 'admin_set_box_room 거절');

-- 허용(회원이 자기 코치 방에서 하는 일)
select is(tests.error_of(format('select public.mark_read(%s)', current_setting('tests.room'))), null, 'mark_read 허용');
select is(tests.error_of(format('select public.search_messages(%s, %L, null)', current_setting('tests.room'), '스쿼트')), null, 'search_messages 허용');
select is(tests.error_of(format('select public.set_room_muted(%s, true)', current_setting('tests.room'))), null, 'set_room_muted 허용');
select is(tests.error_of(format('select public.leave_room(%s)', current_setting('tests.room'))), null, 'leave_room 허용');
reset role;

select * from finish();
rollback;
