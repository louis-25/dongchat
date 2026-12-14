-- AI 코치 3: 계획 요청(한도·진행 중 1개)·계획 저장·코치 방 전달(스펙 2026-12-14-ai-coach-design.md §4.5, §4.6, §5.2, §6.4)

-- ============ 요청 ============
create table public.coach_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  request_date date not null,  -- = kst_today(), 한도 기준
  plan_date date not null,
  source text not null check (source in ('log', 'button')),
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  error_code text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index coach_requests_user_id_request_date_idx on public.coach_requests (user_id, request_date);
create unique index coach_requests_one_pending_idx on public.coach_requests (user_id) where status = 'pending';
alter table public.coach_requests enable row level security;
revoke all on table public.coach_requests from anon, authenticated;
grant select on table public.coach_requests to authenticated;
create policy coach_requests_select_own on public.coach_requests for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_session()));

-- ============ 계획(새로 만들 때마다 새 행) ============
create table public.coach_plans (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  request_id bigint references public.coach_requests (id) on delete set null,
  plan_date date not null,
  plan jsonb not null,
  model text not null,
  created_at timestamptz not null default now()
);
create index coach_plans_user_id_plan_date_idx on public.coach_plans (user_id, plan_date);
create index coach_plans_request_id_idx on public.coach_plans (request_id);
alter table public.coach_plans enable row level security;
revoke all on table public.coach_plans from anon, authenticated;
grant select on table public.coach_plans to authenticated;
create policy coach_plans_select_own on public.coach_plans for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_session()));

-- 사용자 insert grant는 칼럼 단위라 새 칼럼은 쓸 수 없다
alter table public.messages add column coach_plan_id bigint references public.coach_plans (id) on delete set null;
create index messages_coach_plan_id_idx on public.messages (coach_plan_id) where coach_plan_id is not null;

create or replace function private.message_event(p_op text, p_old public.messages, p_new public.messages)
returns table (event text, payload jsonb)
language sql immutable set search_path = ''
as $$
  select 'message',
         jsonb_build_object('id', p_new.id, 'roomId', p_new.room_id, 'senderId', p_new.sender_id,
                            'content', p_new.content, 'replyToId', p_new.reply_to_id, 'createdAt', p_new.created_at,
                            'sticker', p_new.sticker, 'imagePath', p_new.image_path, 'kind', p_new.kind,
                            'imagePaths', to_jsonb(p_new.image_paths), 'pollId', p_new.poll_id,
                            'coachPlanId', p_new.coach_plan_id)
  where p_op = 'INSERT'
  union all
  select 'message_deleted', jsonb_build_object('id', p_new.id, 'roomId', p_new.room_id)
  where p_op = 'UPDATE' and p_old.deleted_at is null and p_new.deleted_at is not null
  union all
  select 'message_edited',
         jsonb_build_object('id', p_new.id, 'roomId', p_new.room_id, 'content', p_new.content, 'editedAt', p_new.edited_at)
  where p_op = 'UPDATE'
    and not (p_old.deleted_at is null and p_new.deleted_at is not null)
    and (p_new.content is distinct from p_old.content or p_new.edited_at is distinct from p_old.edited_at);
$$;
revoke execute on function private.message_event(text, public.messages, public.messages) from public, anon, authenticated;

create or replace function private.broadcast_coach_request(p_request public.coach_requests) returns void
language sql security definer set search_path = ''
as $$
  select private.broadcast('user:' || p_request.user_id, 'coach_request_updated',
    jsonb_build_object('requestId', p_request.id, 'status', p_request.status, 'planDate', p_request.plan_date));
$$;
revoke execute on function private.broadcast_coach_request(public.coach_requests) from public, anon, authenticated;

-- ============ 요청 넣기(기록 저장·버튼 공통) ============
create or replace function private.enqueue_coach_request(p_user_id uuid, p_plan_date date, p_source text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := private.kst_today();
  v_req public.coach_requests;
  v_url text;
  v_secret text;
begin
  -- 같은 회원의 동시 요청 직렬화
  perform 1 from public.coach_profiles where user_id = p_user_id for update;
  if not found then
    raise exception 'COACH_PROFILE_REQUIRED' using hint = '먼저 코칭 프로필을 입력해 주세요.';
  end if;

  update public.coach_requests set status = 'failed', error_code = 'TIMEOUT', finished_at = now()
  where user_id = p_user_id and status = 'pending' and created_at < now() - interval '3 minutes';
  if exists (select 1 from public.coach_requests where user_id = p_user_id and status = 'pending') then
    return 'busy';
  end if;
  if (select count(*) from public.coach_requests where user_id = p_user_id and request_date = v_today) >= 3 then
    return 'limit';
  end if;

  insert into public.coach_requests (user_id, request_date, plan_date, source)
  values (p_user_id, v_today, p_plan_date, p_source)
  returning * into v_req;

  -- 웹훅(pg_net, 비동기). Vault 값이 없으면 호출 없이 넘어간다(3분 뒤 TIMEOUT). 실패해도 요청은 남는다.
  begin
    select decrypted_secret into v_url from vault.decrypted_secrets where name = 'coach_webhook_url';
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'coach_webhook_secret';
    if v_url is not null and v_secret is not null then
      perform net.http_post(
        url := v_url,
        body := jsonb_build_object('requestId', v_req.id),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
        timeout_milliseconds := 10000
      );
    end if;
  exception when others then
    raise warning 'coach webhook failed: %', sqlerrm;
  end;

  perform private.broadcast_coach_request(v_req);
  return 'queued';
end;
$$;
revoke execute on function private.enqueue_coach_request(uuid, date, text) from public, anon, authenticated;

-- "오늘 계획 받기"
create or replace function public.request_coach_plan() returns bigint
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_active_session();
  case private.enqueue_coach_request(auth.uid(), private.kst_today(), 'button')
    when 'limit' then raise exception 'COACH_DAILY_LIMIT' using hint = '오늘은 계획을 더 만들 수 없어요.';
    when 'busy' then raise exception 'COACH_BUSY' using hint = '코치가 계획을 만드는 중이에요.';
    else return (select id from public.coach_requests where user_id = auth.uid() and status = 'pending');
  end case;
end;
$$;
revoke execute on function public.request_coach_plan() from public, anon;
grant execute on function public.request_coach_plan() to authenticated;

-- ============ 전달·실패(Edge Function = service_role) ============
create or replace function public.coach_deliver(p_request_id bigint, p_plan jsonb, p_model text) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_req public.coach_requests;
  v_headline text := p_plan ->> 'headline';
  v_room bigint;
  v_plan_id bigint;
  v_message_id bigint;
begin
  -- 잠금 순서는 enqueue_coach_request와 같게: 프로필 → 요청(반대면 교착)
  perform 1 from public.coach_profiles
  where user_id = (select user_id from public.coach_requests where id = p_request_id) for update;
  select * into v_req from public.coach_requests where id = p_request_id for update;
  if not found or v_req.status <> 'pending' then
    return null;  -- TIMEOUT 처리됨·중복 전달
  end if;
  if char_length(coalesce(v_headline, '')) not between 1 and 120 then
    raise exception 'VALIDATION_FAILED' using hint = '계획 제목은 1~120자여야 해요.';
  end if;

  v_room := private.ensure_coach_room(v_req.user_id);
  insert into public.coach_plans (user_id, request_id, plan_date, plan, model)
  values (v_req.user_id, v_req.id, v_req.plan_date, p_plan, p_model)
  returning id into v_plan_id;
  -- 메시지 트리거가 실시간·방 목록·푸시를 처리한다
  insert into public.messages (room_id, sender_id, content, coach_plan_id)
  values (v_room, (select coach_bot_id from private.coach_settings), v_headline, v_plan_id)
  returning id into v_message_id;
  update public.coach_requests set status = 'done', finished_at = now() where id = p_request_id
  returning * into v_req;
  perform private.broadcast_coach_request(v_req);
  return v_message_id;
end;
$$;
revoke execute on function public.coach_deliver(bigint, jsonb, text) from public, anon, authenticated;
grant execute on function public.coach_deliver(bigint, jsonb, text) to service_role;

create or replace function public.coach_fail(p_request_id bigint, p_error_code text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_req public.coach_requests;
begin
  update public.coach_requests set status = 'failed', error_code = p_error_code, finished_at = now()
  where id = p_request_id and status = 'pending'
  returning * into v_req;
  if found then
    perform private.broadcast_coach_request(v_req);
  end if;
end;
$$;
revoke execute on function public.coach_fail(bigint, text) from public, anon, authenticated;
grant execute on function public.coach_fail(bigint, text) to service_role;
