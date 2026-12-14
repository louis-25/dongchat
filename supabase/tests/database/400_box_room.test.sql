begin;
select plan(17);

select tests.create_user('bx_user@test.com', '{"username":"bx_user"}');
select tests.create_user('bx_other@test.com', '{"username":"bx_other"}');
select tests.create_user('bx_admin@test.com', '{"username":"bx_admin"}');
insert into private.user_roles values (tests.uid('bx_admin@test.com'), 'ADMIN');
select set_config('tests.bot', (select coach_bot_id::text from private.coach_settings), true);

-- 회원이 만든 1:1·단체방·코치 방
select tests.login_as(tests.uid('bx_user@test.com'));
select set_config('tests.dm', public.create_room(null, false, array['bx_other'])::text, true);
select set_config('tests.g1', public.create_room('박스A', true, array['bx_other'])::text, true);
select set_config('tests.g2', public.create_room('박스B', true, array['bx_other'])::text, true);
select set_config('tests.coach', public.upsert_coach_profile('beginner', 'strength', '{}', null, null, 3)::text, true);
select throws_ok(format('select public.admin_set_box_room(%s)', current_setting('tests.g1')), 'P0001', 'ADMIN_FORBIDDEN', '비관리자 지정 불가');
select throws_ok($$ select public.admin_post_week_to_box_room('2026-12-14') $$, 'P0001', 'ADMIN_FORBIDDEN', '비관리자 올리기 불가');
select throws_ok($$ select public.admin_get_coach_settings() $$, 'P0001', 'ADMIN_FORBIDDEN', '비관리자 조회 불가');
reset role;

select tests.login_as(tests.uid('bx_admin@test.com'));
select throws_ok($$ select public.admin_post_week_to_box_room('2026-12-14') $$, 'P0001', 'VALIDATION_FAILED', '단체방 없이 올리기 불가');
select throws_ok($$ select public.admin_post_week_to_box_room('2026-12-15') $$, 'P0001', 'VALIDATION_FAILED', '월요일이 아니면 불가');
select throws_ok(format('select public.admin_set_box_room(%s)', current_setting('tests.dm')), 'P0001', 'VALIDATION_FAILED', '1:1 방 불가');
select throws_ok(format('select public.admin_set_box_room(%s)', current_setting('tests.coach')), 'P0001', 'VALIDATION_FAILED', '코치 방 불가');
select throws_ok($$ select public.admin_set_box_room(-1) $$, 'P0001', 'VALIDATION_FAILED', '없는 방 불가');

select lives_ok(format('select public.admin_set_box_room(%s)', current_setting('tests.g1')), '지정');
select is((public.admin_get_coach_settings() ->> 'boxRoomId')::bigint, current_setting('tests.g1')::bigint, '설정 조회');
select public.admin_set_box_room(current_setting('tests.g1')::bigint);
reset role;
select ok(exists (select 1 from public.chat_room_participants where room_id = current_setting('tests.g1')::bigint and user_id = current_setting('tests.bot')::uuid), '봇 입장');
select is((select count(*)::int from public.messages where room_id = current_setting('tests.g1')::bigint and content = 'AI 코치님이 들어왔어요' and kind = 'system'), 1, '입장 안내 1개(재지정은 no-op)');

-- 다른 방으로 변경
select tests.login_as(tests.uid('bx_admin@test.com'));
select public.admin_set_box_room(current_setting('tests.g2')::bigint);
reset role;
select ok(not exists (select 1 from public.chat_room_participants where room_id = current_setting('tests.g1')::bigint and user_id = current_setting('tests.bot')::uuid), '이전 방에서 빠짐');
select is((select count(*)::int from public.messages where room_id = current_setting('tests.g1')::bigint and content = 'AI 코치님이 나갔어요'), 1, '퇴장 안내');
select ok(exists (select 1 from public.chat_room_participants where room_id = current_setting('tests.g2')::bigint and user_id = current_setting('tests.bot')::uuid), '새 방 입장');

-- 주간 올리기 (봇 강퇴 뒤에도 재입장)
insert into public.wods (wod_date, is_rest, title, content) values ('2026-12-14', false, 'Fran', 'x');
insert into public.wods (wod_date, is_rest) values ('2026-12-15', true);
delete from public.chat_room_participants where room_id = current_setting('tests.g2')::bigint and user_id = current_setting('tests.bot')::uuid;
select tests.login_as(tests.uid('bx_admin@test.com'));
select public.admin_post_week_to_box_room('2026-12-14');
reset role;
select is((select content from public.messages where room_id = current_setting('tests.g2')::bigint and sender_id = current_setting('tests.bot')::uuid and kind = 'user'),
  E'이번 주 와드예요 (12/14~12/20)\n월 Fran · 화 휴식 · 수 (미정) · 목 (미정) · 금 (미정) · 토 (미정) · 일 (미정)\n운동 탭에 기록하면 제가 개인 계획을 보내드려요.', '메시지 본문');
select ok(exists (select 1 from public.chat_room_participants where room_id = current_setting('tests.g2')::bigint and user_id = current_setting('tests.bot')::uuid), '봇 재입장');

select * from finish();
rollback;
