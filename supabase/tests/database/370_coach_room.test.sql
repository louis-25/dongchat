begin;
select plan(42);

select tests.create_user('cr_user@test.com', '{"username":"cr_user"}');
select tests.create_user('cr_other@test.com', '{"username":"cr_other"}');
select tests.create_user('cr_admin@test.com', '{"username":"cr_admin"}');
insert into private.user_roles values (tests.uid('cr_admin@test.com'), 'ADMIN');
select set_config('tests.bot', (select coach_bot_id::text from private.coach_settings), true);

select ok((select is_bot and nickname = 'AI 코치' from public.profiles where id = current_setting('tests.bot')::uuid), '코치 봇 계정');

-- 첫 저장 → 코치 방
select tests.login_as(tests.uid('cr_user@test.com'));
select set_config('tests.room',
  public.upsert_coach_profile('beginner', 'strength', array['knee', 'knee'], ' 무릎 불편 ', '{"back_squat": 80, "deadlift": 100.5}', 3)::text, true);
reset role;
select ok((select is_group and is_coach and name = 'AI 코치' and created_by = tests.uid('cr_user@test.com')
           from public.chat_rooms where id = current_setting('tests.room')::bigint), '그룹·코치 방, 방장 = 회원');
select is((select array_agg(user_id order by user_id) from public.chat_room_participants where room_id = current_setting('tests.room')::bigint),
          (select array_agg(u order by u) from unnest(array[tests.uid('cr_user@test.com'), current_setting('tests.bot')::uuid]) u),
          '멤버 = 회원 + 봇');
select is((select coach_room_id from public.coach_profiles where user_id = tests.uid('cr_user@test.com')),
          current_setting('tests.room')::bigint, 'coach_room_id 일치');
select ok((select level = 'beginner' and goal = 'strength' and injuries = array['knee'] and injury_note = '무릎 불편'
                  and one_rm = '{"back_squat": 80, "deadlift": 100.5}'::jsonb and days_per_week = 3
           from public.coach_profiles where user_id = tests.uid('cr_user@test.com')), '프로필 저장(부상 중복 제거·메모 공백 정리)');

select tests.login_as(tests.uid('cr_user@test.com'));
select is(public.upsert_coach_profile('intermediate', 'gymnastics', '{}', null, null, 4),
          current_setting('tests.room')::bigint, '다시 저장 → 같은 방');

-- 검증
select throws_ok($$ select public.upsert_coach_profile('pro', 'strength', '{}', null, null, 3) $$, 'P0001', 'VALIDATION_FAILED', '잘못된 level');
select throws_ok($$ select public.upsert_coach_profile('beginner', 'fun', '{}', null, null, 3) $$, 'P0001', 'VALIDATION_FAILED', '잘못된 goal');
select throws_ok($$ select public.upsert_coach_profile('beginner', 'strength', array['tail'], null, null, 3) $$, 'P0001', 'VALIDATION_FAILED', '잘못된 부상 부위');
select throws_ok($$ select public.upsert_coach_profile('beginner', 'strength', '{}', null, '{"bench": 80}', 3) $$, 'P0001', 'VALIDATION_FAILED', '잘못된 1RM 키');
select throws_ok($$ select public.upsert_coach_profile('beginner', 'strength', '{}', null, '{"clean": 600}', 3) $$, 'P0001', 'VALIDATION_FAILED', '1RM 범위 밖');
select throws_ok($$ select public.upsert_coach_profile('beginner', 'strength', '{}', null, '{"clean": "80"}', 3) $$, 'P0001', 'VALIDATION_FAILED', '1RM 숫자 아님');
select throws_ok($$ select public.upsert_coach_profile('beginner', 'strength', '{}', repeat('가', 201), null, 3) $$, 'P0001', 'VALIDATION_FAILED', '부상 메모 200자 초과');
select throws_ok($$ select public.upsert_coach_profile('beginner', 'strength', '{}', null, null, 8) $$, 'P0001', 'VALIDATION_FAILED', '주당 일수 범위 밖');
select throws_ok($$ insert into public.coach_profiles (user_id, level, goal, days_per_week) values (auth.uid(), 'beginner', 'strength', 3) $$,
                 '42501', null, '직접 insert 불가');
select is((select count(*)::int from public.coach_profiles), 1, '본인 프로필 1행');
reset role;

select tests.login_as(tests.uid('cr_other@test.com'));
select is((select count(*)::int from public.coach_profiles), 0, '다른 회원은 0행');
reset role;

-- 잠긴 방
select tests.login_as(tests.uid('cr_user@test.com'));
select throws_ok(format('select public.invite_to_room(%s, array[%L])', current_setting('tests.room'), 'cr_other'),
                 'P0001', 'VALIDATION_FAILED', '초대 거절');
select throws_ok(format('select public.kick_member(%s, %L)', current_setting('tests.room'), current_setting('tests.bot')),
                 'P0001', 'VALIDATION_FAILED', '봇 내보내기 거절');
select throws_ok(format('select public.set_room_notice(%s, null)', current_setting('tests.room')),
                 'P0001', 'VALIDATION_FAILED', '공지 거절');
select throws_ok(format('select public.create_poll(%s, %L, array[%L, %L], false, false, false, null)', current_setting('tests.room'), '질문', 'a', 'b'),
                 'P0001', 'VALIDATION_FAILED', '투표 거절');
select lives_ok(format($$ insert into public.messages (room_id, content) values (%s, '오늘 스쿼트 했어요') $$, current_setting('tests.room')), '회원 메시지 가능');
select lives_ok(format($$ select public.set_reaction((select max(id) from public.messages where room_id = %s), '👍') $$, current_setting('tests.room')), '반응 가능');
reset role;
select throws_ok(format('select public.create_webhook(%L, %s)', '봇', current_setting('tests.room')), 'P0001', 'VALIDATION_FAILED', '웹훅(SQL Editor) 거절');
insert into storage.objects (bucket_id, name, owner_id)
values ('chat-images', current_setting('tests.room') || '/11111111-1111-4111-8111-111111111111.jpg', tests.uid('cr_user@test.com')::text);

-- 관리자: 일반 그룹 방은 보이고 코치 방은 안 보임
select tests.login_as(tests.uid('cr_other@test.com'));
select public.create_room('cr_group', true, array['cr_user']);
reset role;
select set_config('tests.group', tests.room_id('cr_group')::text, true);
select set_config('tests.total', (select count(*)::text from public.chat_rooms where not is_coach), true);

select tests.login_as(tests.uid('cr_admin@test.com'));
select throws_ok(format('select public.admin_create_webhook(%L, %s)', '봇', current_setting('tests.room')), 'P0001', 'VALIDATION_FAILED', '관리자 웹훅 거절');
select ok(not (public.admin_list_webhooks() -> 'rooms') @> jsonb_build_array(jsonb_build_object('id', current_setting('tests.room')::bigint)), '웹훅 방 목록에 없음');
select is((select count(*)::int from public.chat_rooms where id = current_setting('tests.room')::bigint), 0, '관리자: 방 0행');
select is((select count(*)::int from public.chat_room_participants where room_id = current_setting('tests.room')::bigint), 0, '관리자: 참여자 0행');
select is((select count(*)::int from public.messages where room_id = current_setting('tests.room')::bigint), 0, '관리자: 메시지 0행');
select is((select count(*)::int from public.message_reactions r where r.user_id = tests.uid('cr_user@test.com')), 0, '관리자: 반응 0행');
select is((select count(*)::int from storage.objects where bucket_id = 'chat-images' and name like current_setting('tests.room') || '/%'), 0, '관리자: 사진 0행');
select throws_ok(format('select * from public.search_messages(%s, %L, null)', current_setting('tests.room'), '스쿼트'), 'P0001', 'CHAT_FORBIDDEN', '관리자: 검색 거절');
select is(private.can_receive_topic('room:' || current_setting('tests.room')), false, '관리자: 실시간 토픽 거부');
select set_config('tests.list', public.admin_list_rooms(1, 100)::text, true);
select ok(not (current_setting('tests.list')::jsonb -> 'items') @> jsonb_build_array(jsonb_build_object('id', current_setting('tests.room')::bigint)), '관리자 방 목록에 없음');
select is((current_setting('tests.list')::jsonb ->> 'total')::int, current_setting('tests.total')::int, '총계도 코치 방 제외');
select is(private.can_receive_topic('room:' || current_setting('tests.group')), true, '관리자: 일반 방 토픽 수신');
select is((select count(*)::int from public.chat_rooms where id = current_setting('tests.group')::bigint), 1, '관리자: 비멤버 일반 방은 보임');
select ok((current_setting('tests.list')::jsonb -> 'items') @> jsonb_build_array(jsonb_build_object('id', current_setting('tests.group')::bigint)), '관리자 방 목록에 일반 방');
reset role;

-- 나가면 방 삭제, 다시 저장하면 새 방
select tests.login_as(tests.uid('cr_user@test.com'));
select public.leave_room(current_setting('tests.room')::bigint);
reset role;
select is((select count(*)::int from public.chat_rooms where id = current_setting('tests.room')::bigint), 0, '나가면 방 삭제');
select is((select coach_room_id from public.coach_profiles where user_id = tests.uid('cr_user@test.com')), null, 'coach_room_id null');
select tests.login_as(tests.uid('cr_user@test.com'));
select isnt(public.upsert_coach_profile('beginner', 'strength', '{}', null, null, 3), current_setting('tests.room')::bigint, '다시 저장 → 새 방');
reset role;

-- 정지된 회원은 본인 행도 못 읽음
insert into private.user_access (user_id, banned_until) values (tests.uid('cr_user@test.com'), now() + interval '1 day');
select tests.login_as(tests.uid('cr_user@test.com'));
select is((select count(*)::int from public.coach_profiles), 0, '정지 회원 0행');
reset role;

select * from finish();
rollback;
