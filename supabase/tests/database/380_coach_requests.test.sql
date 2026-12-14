begin;
select plan(28);

-- Vault 값 없음 = 웹훅 호출 생략(롤백으로 seed 값 복원)
delete from vault.secrets where name in ('coach_webhook_url', 'coach_webhook_secret');

select tests.create_user('rq_user@test.com', '{"username":"rq_user"}');
select tests.create_user('rq_other@test.com', '{"username":"rq_other"}');
select set_config('tests.bot', (select coach_bot_id::text from private.coach_settings), true);

-- 프로필 없음
select tests.login_as(tests.uid('rq_user@test.com'));
select throws_ok('select public.request_coach_plan()', 'P0001', 'COACH_PROFILE_REQUIRED', '프로필 없음 → COACH_PROFILE_REQUIRED');
select set_config('tests.room1', public.upsert_coach_profile('beginner', 'strength', '{}', null, null, 3)::text, true);

-- 첫 요청 → pending, 바로 또 → busy
select set_config('tests.r1', public.request_coach_plan()::text, true);
select ok((select status = 'pending' and source = 'button' and plan_date = request_date and error_code is null
           from public.coach_requests where id = current_setting('tests.r1')::bigint), '첫 요청 pending(본인 읽기)');
select throws_ok('select public.request_coach_plan()', 'P0001', 'COACH_BUSY', '진행 중 → COACH_BUSY');
select throws_ok($$ insert into public.coach_requests (user_id, request_date, plan_date, source, status)
                    values (auth.uid(), now()::date, now()::date, 'button', 'pending') $$, '42501', null, '요청 직접 insert 불가');
select throws_ok(format('select public.coach_deliver(%s, %L, %L)', current_setting('tests.r1'), '{"headline":"x"}', 'm'),
                 '42501', null, 'authenticated → coach_deliver 거부');
select throws_ok(format('select public.coach_fail(%s, %L)', current_setting('tests.r1'), 'X'), '42501', null, 'authenticated → coach_fail 거부');
select throws_ok(format($$ insert into public.messages (room_id, content, coach_plan_id) values (%s, 'x', null) $$, current_setting('tests.room1')),
                 '42501', null, '사용자는 coach_plan_id를 못 씀');
-- 요청 중 코치 방을 나감 → 방 삭제
select public.leave_room(current_setting('tests.room1')::bigint);
reset role;
select is((select count(*)::int from net.http_request_queue where url like '%/functions/v1/coach'), 0, 'Vault 미설정이면 호출 없음');

-- 전달(service_role)
set local role service_role;
select throws_ok(format('select public.coach_deliver(%s, %L, %L)', current_setting('tests.r1'), '{"headline":""}', 'm'),
                 'P0001', 'VALIDATION_FAILED', 'headline 빈 값');
select throws_ok(format('select public.coach_deliver(%s, %L, %L)', current_setting('tests.r1'), jsonb_build_object('headline', repeat('가', 121)), 'm'),
                 'P0001', 'VALIDATION_FAILED', 'headline 120자 초과');
select set_config('tests.m1', public.coach_deliver(current_setting('tests.r1')::bigint, '{"headline":"오늘은 가볍게"}', 'm')::text, true);
select is(public.coach_deliver(current_setting('tests.r1')::bigint, '{"headline":"또"}', 'm'), null, '다시 전달 → null');
reset role;

select is((select count(*)::int from public.coach_plans where request_id = current_setting('tests.r1')::bigint), 1, '계획 1행(두 번째 전달은 무시)');
select ok((select p.user_id = tests.uid('rq_user@test.com') and p.plan = '{"headline":"오늘은 가볍게"}' and p.model = 'm'
                  and p.plan_date = r.plan_date
           from public.coach_plans p join public.coach_requests r on r.id = p.request_id
           where p.request_id = current_setting('tests.r1')::bigint), '계획 내용');
select ok((select m.sender_id = current_setting('tests.bot')::uuid and m.content = '오늘은 가볍게' and m.kind = 'user'
                  and m.coach_plan_id = (select id from public.coach_plans where request_id = current_setting('tests.r1')::bigint)
           from public.messages m where m.id = current_setting('tests.m1')::bigint), '봇이 계획 메시지(coach_plan_id)');
select ok((select r.is_coach and r.id <> current_setting('tests.room1')::bigint
           from public.messages m join public.chat_rooms r on r.id = m.room_id where m.id = current_setting('tests.m1')::bigint),
          '나간 뒤에는 새 코치 방으로 전달');
select is((select coach_room_id from public.coach_profiles where user_id = tests.uid('rq_user@test.com')),
          (select room_id from public.messages where id = current_setting('tests.m1')::bigint), 'coach_room_id 갱신');
select ok((select status = 'done' and finished_at is not null from public.coach_requests where id = current_setting('tests.r1')::bigint), '요청 done');
select is((select count(*)::int from public.messages where coach_plan_id is not null), 1, '계획 메시지 1개');
select is((select payload -> 'coachPlanId' from private.message_event('INSERT', null,
             (select m from public.messages m where m.id = current_setting('tests.m1')::bigint))),
          (select to_jsonb(id) from public.coach_plans where request_id = current_setting('tests.r1')::bigint), '실시간 페이로드에 coachPlanId');

-- 3분 지난 pending → TIMEOUT, 새 요청
select tests.login_as(tests.uid('rq_user@test.com'));
select set_config('tests.r2', public.request_coach_plan()::text, true);
reset role;
update public.coach_requests set created_at = now() - interval '4 minutes' where id = current_setting('tests.r2')::bigint;
-- 이번엔 Vault 설정 → 큐에 쌓임
select vault.create_secret('http://coach.test/hook', 'coach_webhook_url');
select vault.create_secret('c0ach', 'coach_webhook_secret');
select tests.login_as(tests.uid('rq_user@test.com'));
select set_config('tests.r3', public.request_coach_plan()::text, true);
reset role;
select ok((select status = 'failed' and error_code = 'TIMEOUT' and finished_at is not null
           from public.coach_requests where id = current_setting('tests.r2')::bigint), '오래된 pending → failed/TIMEOUT');
select ok((select status = 'pending' from public.coach_requests where id = current_setting('tests.r3')::bigint), '새 요청 pending');
select ok(exists (select 1 from net.http_request_queue
                  where url = 'http://coach.test/hook' and headers ->> 'x-webhook-secret' = 'c0ach'
                    and timeout_milliseconds = 10000
                    and convert_from(body, 'utf8')::jsonb = jsonb_build_object('requestId', current_setting('tests.r3')::bigint)),
          'Vault 설정 시 requestId·비밀 헤더·timeout으로 호출');

-- 실패
set local role service_role;
select public.coach_fail(current_setting('tests.r3')::bigint, 'MODEL_ERROR');
select public.coach_fail(current_setting('tests.r3')::bigint, 'OTHER');
reset role;
select ok((select status = 'failed' and error_code = 'MODEL_ERROR' and finished_at is not null
           from public.coach_requests where id = current_setting('tests.r3')::bigint), 'coach_fail → failed(이후 호출 무시)');

-- 오늘 3개(실패 포함) → 한도
select tests.login_as(tests.uid('rq_user@test.com'));
select throws_ok('select public.request_coach_plan()', 'P0001', 'COACH_DAILY_LIMIT', '4번째 → COACH_DAILY_LIMIT');
select is((select count(*)::int from public.coach_requests), 3, '본인 요청 3행');
select is((select count(*)::int from public.coach_plans), 1, '본인 계획 1행');
reset role;

select tests.login_as(tests.uid('rq_other@test.com'));
select is((select count(*)::int from public.coach_requests), 0, '다른 회원: 요청 0행');
select is((select count(*)::int from public.coach_plans), 0, '다른 회원: 계획 0행');
reset role;

select * from finish();
rollback;
