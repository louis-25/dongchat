begin;
select plan(18);

select tests.create_user('cc_admin@test.com', '{"username":"cc_admin"}');
select tests.create_user('cc_user@test.com', '{"username":"cc_user"}');
insert into private.user_roles values (tests.uid('cc_admin@test.com'), 'ADMIN');

select is(private.kst_today(), (now() at time zone 'Asia/Seoul')::date, 'kst_today = 한국 날짜');

-- 일반 사용자
select tests.login_as(tests.uid('cc_user@test.com'));
select cmp_ok((select count(*) from public.movements), '>=', 80::bigint, '동작 카드 80개 이상');
select is((select count(*)::int from public.movements where slug = 'back-squat'), 1, 'back-squat 존재');
select lives_ok($$ select * from public.wods $$, 'wods 읽기');
select throws_ok($$ insert into public.movements (slug, name_ko, name_en, category, measure, cue) values ('zz-test', 'a', 'a', 'accessory', 'reps', 'c') $$, '42501', null, '동작 카드 쓰기 불가');
select throws_ok($$ insert into public.wods (wod_date, is_rest) values (current_date, true) $$, '42501', null, 'wods 직접 쓰기 불가');
select throws_ok($$ select public.admin_upsert_wods('2026-12-14', '[]') $$, 'P0001', 'ADMIN_FORBIDDEN', '비관리자 와드 저장 불가');
reset role;

-- 데이터 무결성(check는 insert 때 이미 통과) + 필수 slug
select is((select count(*)::int from unnest(array['air-squat','back-squat','front-squat','deadlift','clean','snatch','thruster','push-up','pull-up','burpee','wall-ball','kettlebell-swing','box-jump','double-under','row','sit-up','lunge','strict-press','toes-to-bar','plank','bird-dog','glute-bridge','cat-cow','dead-bug','face-pull','banded-pull-apart','hip-90-90','couch-stretch']) s where exists (select 1 from public.movements where slug = s)), 28, '필수 slug 모두 존재');

-- 관리자
select tests.login_as(tests.uid('cc_admin@test.com'));
select throws_ok($$ select public.admin_upsert_wods('2026-12-15', '[]') $$, 'P0001', 'VALIDATION_FAILED', '화요일 시작 거부');
select throws_ok($$ select public.admin_upsert_wods('2026-12-14', '[{"date":"2026-12-21","isRest":true}]') $$, 'P0001', 'VALIDATION_FAILED', '주 밖 날짜 거부');
select throws_ok($$ select public.admin_upsert_wods('2026-12-14', '[{"date":"2026-12-14","isRest":true},{"date":"2026-12-14","isRest":true}]') $$, 'P0001', 'VALIDATION_FAILED', '중복 날짜 거부');
select throws_ok($$ select public.admin_upsert_wods('2026-12-14', '[{"date":"2026-12-14","isRest":true,"title":"x"}]') $$, 'P0001', 'VALIDATION_FAILED', '휴식 행에 title 거부');
select throws_ok($$ select public.admin_upsert_wods('2026-12-14', '[{"date":"2026-12-14","isRest":false,"title":"Fran","content":null}]') $$, 'P0001', 'VALIDATION_FAILED', '와드 행에 content 없음 거부');
select throws_ok($$ select public.admin_upsert_wods('2026-12-14', '{}') $$, 'P0001', 'VALIDATION_FAILED', 'items가 배열이 아니면 거부');

select lives_ok($$ select public.admin_upsert_wods('2026-12-14', '[
  {"date":"2026-12-14","isRest":false,"title":"Fran","content":"21-15-9 thruster, pull-up"},
  {"date":"2026-12-15","isRest":true},
  {"date":"2026-12-16","isRest":false,"title":"Cindy","content":"20분 AMRAP"}]') $$, '3일 저장');
reset role;
select is((select count(*)::int from public.wods where wod_date between '2026-12-14' and '2026-12-20'), 3, '3행');
select is((select is_rest from public.wods where wod_date = '2026-12-15'), true, '휴식 행');

select tests.login_as(tests.uid('cc_admin@test.com'));
select public.admin_upsert_wods('2026-12-14', '[{"date":"2026-12-14","isRest":false,"title":"Fran 2","content":"x"}]');
reset role;
select is((select count(*)::int from public.wods where wod_date between '2026-12-14' and '2026-12-20'), 1, '다시 1개만 저장 → 나머지 삭제');

select * from finish();
rollback;
