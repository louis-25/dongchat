begin;
select plan(5);

select tests.create_user('cl_user@test.com', '{"username":"cl_user"}');
select tests.create_user('cl_other@test.com', '{"username":"cl_other"}');
select tests.create_user('cl_admin@test.com', '{"username":"cl_admin"}');
insert into private.user_roles values (tests.uid('cl_admin@test.com'), 'ADMIN');

select tests.login_as(tests.uid('cl_user@test.com'));
select set_config('tests.coach', public.upsert_coach_profile('beginner', 'strength', '{}', null, null, 3)::text, true);
select set_config('tests.group', public.create_room('일반방', true, array['cl_other'])::text, true);
reset role;

-- 두 방에 사진이 남아 있다(코치 방 사진은 폼 체크·부상 부위일 수 있다)
insert into storage.objects (bucket_id, name, owner_id) values
  ('chat-images', current_setting('tests.coach') || '/00000000-0000-0000-0000-000000000001.jpg', tests.uid('cl_user@test.com')::text),
  ('chat-images', current_setting('tests.group') || '/00000000-0000-0000-0000-000000000002.jpg', tests.uid('cl_user@test.com')::text);

-- 회원이 코치 방을 나가면 방은 지워지고(봇만 남음) 사진은 남는다
select tests.login_as(tests.uid('cl_user@test.com'));
select lives_ok(format('select public.leave_room(%s)', current_setting('tests.coach')), '코치 방 나가기');
reset role;
select is((select count(*)::int from public.chat_rooms where id = current_setting('tests.coach')::bigint), 0, '코치 방 삭제');
select is((select coach_room_id from public.coach_profiles where user_id = tests.uid('cl_user@test.com')), null, 'coach_room_id 비움');

select tests.login_as(tests.uid('cl_admin@test.com'));
select is((select count(*)::int from storage.objects
           where bucket_id = 'chat-images' and name like current_setting('tests.coach') || '/%'), 0,
          '지워진 코치 방 사진은 관리자도 못 봄');
select is((select count(*)::int from storage.objects
           where bucket_id = 'chat-images' and name like current_setting('tests.group') || '/%'), 1,
          '일반 방 사진은 관리자 열람 가능');
reset role;

select * from finish();
rollback;
