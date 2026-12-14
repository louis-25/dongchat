begin;
select plan(28);

-- Vault 값 없음 = 웹훅 호출 생략(롤백으로 seed 값 복원)
delete from vault.secrets where name in ('coach_webhook_url', 'coach_webhook_secret');

select set_config('tests.today', private.kst_today()::text, true);
select tests.create_user('wl_user@test.com', '{"username":"wl_user"}');
select tests.create_user('wl_other@test.com', '{"username":"wl_other"}');
select set_config('tests.bs', (select id::text from public.movements where slug = 'back-squat'), true);
select set_config('tests.air', (select id::text from public.movements where slug = 'air-squat'), true);
select set_config('tests.hold', (select id::text from public.movements where slug = 'handstand-hold'), true);
select set_config('tests.run', (select id::text from public.movements where slug = 'run'), true);
select set_config('tests.row', (select id::text from public.movements where slug = 'row'), true);

-- 프로필 없음 → 기록 전에 거절
select tests.login_as(tests.uid('wl_user@test.com'));
select throws_ok($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', 'x', false, null, '[]') $$,
                 'P0001', 'COACH_PROFILE_REQUIRED', '프로필 없음 → COACH_PROFILE_REQUIRED');
select is((select count(*)::int from public.workout_logs), 0, '프로필 없으면 기록 없음');
select public.upsert_coach_profile('beginner', 'strength', '{}', null, null, 3);

-- 오늘 저장
select set_config('tests.r1', public.save_workout_log(current_setting('tests.today')::date, 'moderate', '좋았어요', true, '12:34',
  format('[{"movementId":%s,"sets":5,"reps":3,"weightKg":60.5},{"movementId":%s,"reps":20}]',
         current_setting('tests.bs'), current_setting('tests.air'))::jsonb)::text, true);
select is(current_setting('tests.r1')::jsonb ->> 'plan', 'queued', '반환 plan = queued');
select ok((select rpe = 'moderate' and memo = '좋았어요' and wod_done and wod_result = '12:34'
           from public.workout_logs where id = (current_setting('tests.r1')::jsonb ->> 'logId')::bigint), '로그 저장');
select is((select array_agg(movement_id order by position) from public.workout_log_entries
           where log_id = (current_setting('tests.r1')::jsonb ->> 'logId')::bigint),
          array[current_setting('tests.bs')::bigint, current_setting('tests.air')::bigint], '항목 순서 = position');
select ok((select weight_kg = 60.5 and sets = 5 from public.workout_log_entries where position = 0
           and log_id = (current_setting('tests.r1')::jsonb ->> 'logId')::bigint), '항목 값');
select ok((select plan_date = current_setting('tests.today')::date + 1 and source = 'log' from public.coach_requests
           where user_id = tests.uid('wl_user@test.com')), '요청 plan_date = 내일, source = log');

-- 같은 날 다시 저장 → 로그 1행, 새 항목만
select public.save_workout_log(current_setting('tests.today')::date, 'hard', null, false, null,
  format('[{"movementId":%s,"reps":10,"weightKg":0}]', current_setting('tests.bs'))::jsonb);
select is((select count(*)::int from public.workout_logs), 1, '로그 1행');
select is((select count(*)::int from public.workout_log_entries), 1, '항목은 새 것만');
select is((select rpe from public.workout_logs), 'hard', '덮어씀');

-- 어제 OK, 그제·내일 거절
reset role;
update public.coach_requests set status = 'done', finished_at = now() where user_id = tests.uid('wl_user@test.com');
select tests.login_as(tests.uid('wl_user@test.com'));
select is(public.save_workout_log(current_setting('tests.today')::date - 1, 'easy', 'm', false, null, '[]') ->> 'plan', 'queued', '어제 OK');
select ok(exists (select 1 from public.coach_requests where plan_date = current_setting('tests.today')::date), '어제 기록 → plan_date = 오늘');
select throws_ok($$ select public.save_workout_log(current_setting('tests.today')::date - 2, 'easy', 'm', false, null, '[]') $$, 'P0001', 'VALIDATION_FAILED', '그제 거절');
select throws_ok($$ select public.save_workout_log(current_setting('tests.today')::date + 1, 'easy', 'm', false, null, '[]') $$, 'P0001', 'VALIDATION_FAILED', '내일 거절');

-- measure 표
select throws_ok(format($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, false, null, '[{"movementId":%s,"reps":3}]') $$, current_setting('tests.bs')),
                 'P0001', 'VALIDATION_FAILED', 'weight_reps에 weight 없음');
select throws_ok(format($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, false, null, '[{"movementId":%s,"reps":3,"weightKg":10}]') $$, current_setting('tests.air')),
                 'P0001', 'VALIDATION_FAILED', 'reps에 weight 있음');
select throws_ok(format($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, false, null, '[{"movementId":%s,"durationSec":60}]') $$, current_setting('tests.run')),
                 'P0001', 'VALIDATION_FAILED', 'distance에 distance_m 없음');
select throws_ok(format($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, false, null, '[{"movementId":%s,"durationSec":-5}]') $$, current_setting('tests.hold')),
                 'P0001', 'VALIDATION_FAILED', '음수 거절');
select throws_ok(format($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, false, null, '[{"movementId":%s,"reps":0}]') $$, current_setting('tests.air')),
                 'P0001', 'VALIDATION_FAILED', '0 reps 거절');
select throws_ok($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, false, null, '[{"movementId":999999,"reps":3}]') $$,
                 'P0001', 'VALIDATION_FAILED', '없는 동작');
select lives_ok(format($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, false, null, '[{"movementId":%s,"calories":15,"durationSec":120}]') $$, current_setting('tests.row')),
                'calories + 선택 duration OK');

-- 항목 0개
select throws_ok($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, false, null, '[]') $$, 'P0001', 'VALIDATION_FAILED', '빈 기록 거절');
select lives_ok($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, true, null, '[]') $$, '항목 0개 + wod_done OK');
select throws_ok(format($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, false, null, %L) $$,
                        (select jsonb_agg(jsonb_build_object('movementId', current_setting('tests.air')::bigint, 'reps', 1))::text from generate_series(1, 21))),
                 'P0001', 'VALIDATION_FAILED', '항목 21개 거절');
select throws_ok($$ select public.save_workout_log(current_setting('tests.today')::date, 'easy', null, false, '9:00', '[]') $$, 'P0001', 'VALIDATION_FAILED', 'wod_done=false인데 결과');

-- 한도 소진 뒤에도 로그는 저장
reset role;
insert into public.coach_requests (user_id, request_date, plan_date, source, status, finished_at)
select tests.uid('wl_other@test.com'), current_setting('tests.today')::date, current_setting('tests.today')::date, 'button', 'done', now() from generate_series(1, 3);
select tests.login_as(tests.uid('wl_other@test.com'));
select public.upsert_coach_profile('beginner', 'strength', '{}', null, null, 3);
select is(public.save_workout_log(current_setting('tests.today')::date, 'easy', '한도', false, null, '[]') ->> 'plan', 'limit', '한도 → plan = limit');
select is((select count(*)::int from public.workout_logs), 1, '한도여도 로그 저장(본인 1행만 보임)');

-- 직접 insert 불가
select throws_ok($$ insert into public.workout_logs (user_id, log_date, rpe, wod_done) values (auth.uid(), current_setting('tests.today')::date - 1, 'easy', true) $$,
                 '42501', null, '직접 insert 불가');

select * from finish();
rollback;
