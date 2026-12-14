-- AI 코치 2: 코치 봇, 회원별 잠긴 코치 방, 코칭 프로필, 관리자 열람 제외(스펙 2026-12-14-ai-coach-design.md §4.3, §4.7, §4.8, §5.1)

-- ============ 코치 방 표시 ============
alter table public.chat_rooms add column is_coach boolean not null default false;  -- 사용자 update grant 없음

-- ============ 설정(1행) ============
create table private.coach_settings (
  id boolean primary key default true check (id),
  coach_bot_id uuid not null references public.profiles (id),
  box_room_id bigint references public.chat_rooms (id) on delete set null
);
create index coach_settings_coach_bot_id_idx on private.coach_settings (coach_bot_id);
create index coach_settings_box_room_id_idx on private.coach_settings (box_room_id);
revoke all on table private.coach_settings from public, anon, authenticated;
insert into private.coach_settings (coach_bot_id) values (private.create_bot('AI 코치'));

-- ============ 코칭 프로필 ============
create table public.coach_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  goal text not null check (goal in ('strength', 'conditioning', 'weight_loss', 'gymnastics')),
  injuries text[] not null default '{}'
    check (injuries <@ array['shoulder', 'lower_back', 'knee', 'wrist', 'elbow', 'hip', 'ankle', 'neck']),
  injury_note text check (char_length(injury_note) between 1 and 200),
  -- 값 범위(1~500)는 upsert_coach_profile이 검사한다(check에 하위 질의 불가)
  one_rm jsonb not null default '{}'
    check (jsonb_typeof(one_rm) = 'object'
           and one_rm - array['back_squat', 'deadlift', 'clean', 'snatch', 'strict_press'] = '{}'::jsonb),
  days_per_week int not null check (days_per_week between 1 and 7),
  -- set null이 없으면 회원이 코치 방을 나갈 때 방 삭제 트리거가 FK에 막힌다
  coach_room_id bigint references public.chat_rooms (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index coach_profiles_coach_room_id_idx on public.coach_profiles (coach_room_id);
create trigger coach_profiles_set_updated_at before update on public.coach_profiles
  for each row execute function private.set_updated_at();
alter table public.coach_profiles enable row level security;
revoke all on table public.coach_profiles from anon, authenticated;
grant select on table public.coach_profiles to authenticated;
create policy coach_profiles_select_own on public.coach_profiles for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_session()));

-- 회원·봇 둘 다 있는 코치 방을 돌려주고, 없으면(처음, 또는 나간 뒤) 새로 만든다.
create or replace function private.ensure_coach_room(p_user_id uuid) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_bot uuid := (select coach_bot_id from private.coach_settings);
  v_room bigint;
begin
  select coach_room_id into v_room from public.coach_profiles where user_id = p_user_id for update;
  if not found then
    raise exception 'COACH_PROFILE_REQUIRED' using hint = '먼저 코칭 프로필을 입력해 주세요.';
  end if;
  if v_room is not null and (select count(*) from public.chat_room_participants
                             where room_id = v_room and user_id in (p_user_id, v_bot)) = 2 then
    return v_room;
  end if;

  insert into public.chat_rooms (name, is_group, created_by, is_coach)
  values ('AI 코치', true, p_user_id, true) returning id into v_room;
  insert into public.chat_room_participants (room_id, user_id) values (v_room, p_user_id), (v_room, v_bot);
  update public.coach_profiles set coach_room_id = v_room where user_id = p_user_id;
  return v_room;
end;
$$;
revoke execute on function private.ensure_coach_room(uuid) from public, anon, authenticated;

-- 프로필 저장(없으면 만들고 있으면 덮어씀) 후 코치 방 id
create or replace function public.upsert_coach_profile(
  p_level text, p_goal text, p_injuries text[], p_injury_note text, p_one_rm jsonb, p_days_per_week int
) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_injuries text[];
  v_note text := nullif(btrim(coalesce(p_injury_note, '')), '');
  v_one_rm jsonb := coalesce(p_one_rm, '{}'::jsonb);
begin
  perform private.require_active_session();
  if p_level is null or p_level not in ('beginner', 'intermediate', 'advanced') then
    raise exception 'VALIDATION_FAILED' using hint = '경력을 골라 주세요.';
  end if;
  if p_goal is null or p_goal not in ('strength', 'conditioning', 'weight_loss', 'gymnastics') then
    raise exception 'VALIDATION_FAILED' using hint = '목표를 골라 주세요.';
  end if;
  select coalesce(array_agg(distinct i order by i), '{}') into v_injuries from unnest(coalesce(p_injuries, '{}')) i;
  if not v_injuries <@ array['shoulder', 'lower_back', 'knee', 'wrist', 'elbow', 'hip', 'ankle', 'neck'] then
    raise exception 'VALIDATION_FAILED' using hint = '부상 부위가 올바르지 않아요.';
  end if;
  if char_length(v_note) > 200 then
    raise exception 'VALIDATION_FAILED' using hint = '부상 메모는 200자까지 쓸 수 있어요.';
  end if;
  if jsonb_typeof(v_one_rm) <> 'object' or exists (
    select 1 from jsonb_each(v_one_rm) e
    where e.key not in ('back_squat', 'deadlift', 'clean', 'snatch', 'strict_press')
       or case when jsonb_typeof(e.value) = 'number' then e.value::numeric not between 1 and 500 else true end
  ) then
    raise exception 'VALIDATION_FAILED' using hint = '1RM은 1~500kg으로 입력해 주세요.';
  end if;
  if p_days_per_week is null or p_days_per_week not between 1 and 7 then
    raise exception 'VALIDATION_FAILED' using hint = '주당 운동 일수는 1~7일이에요.';
  end if;

  insert into public.coach_profiles (user_id, level, goal, injuries, injury_note, one_rm, days_per_week)
  values (auth.uid(), p_level, p_goal, v_injuries, v_note, v_one_rm, p_days_per_week)
  on conflict (user_id) do update
    set level = excluded.level, goal = excluded.goal, injuries = excluded.injuries, injury_note = excluded.injury_note,
        one_rm = excluded.one_rm, days_per_week = excluded.days_per_week;
  return private.ensure_coach_room(auth.uid());
end;
$$;
revoke execute on function public.upsert_coach_profile(text, text, text[], text, jsonb, int) from public, anon;
grant execute on function public.upsert_coach_profile(text, text, text[], text, jsonb, int) to authenticated;

-- ============ 관리자 열람: 코치 방 제외 ============
create or replace function private.admin_can_view_room(p_room_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin() and not coalesce((select is_coach from public.chat_rooms where id = p_room_id), false);
$$;
revoke execute on function private.admin_can_view_room(bigint) from public, anon;
grant execute on function private.admin_can_view_room(bigint) to authenticated;

drop policy chat_rooms_select on public.chat_rooms;
drop policy chat_room_participants_select on public.chat_room_participants;
drop policy messages_select on public.messages;
create policy chat_rooms_select on public.chat_rooms for select to authenticated
  using ((select private.is_room_member(id)) or ((select private.is_admin()) and private.admin_can_view_room(id)));
create policy chat_room_participants_select on public.chat_room_participants for select to authenticated
  using ((select private.is_room_member(room_id)) or ((select private.is_admin()) and private.admin_can_view_room(room_id)));
create policy messages_select on public.messages for select to authenticated
  using ((select private.is_room_member(room_id)) or ((select private.is_admin()) and private.admin_can_view_room(room_id)));

drop policy chat_images_select on storage.objects;
create policy chat_images_select on storage.objects for select to authenticated
  using (bucket_id = 'chat-images'
         and ((select private.is_room_member(private.image_room_id(name)))
              or ((select private.is_admin()) and private.admin_can_view_room(private.image_room_id(name)))));

create or replace function private.can_receive_topic(p_topic text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    case
      when p_topic ~ '^room:[0-9]{1,18}$' then
        private.is_room_member(split_part(p_topic, ':', 2)::bigint)
        or private.admin_can_view_room(split_part(p_topic, ':', 2)::bigint)
      when p_topic ~ '^user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        private.is_active_session() and split_part(p_topic, ':', 2) = auth.uid()::text
      else false
    end,
    false);
$$;
revoke execute on function private.can_receive_topic(text) from public, anon;
grant execute on function private.can_receive_topic(text) to authenticated;

create or replace function private.can_see_message(p_message_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.messages m
    where m.id = p_message_id and (private.is_room_member(m.room_id) or private.admin_can_view_room(m.room_id))
  );
$$;
revoke execute on function private.can_see_message(bigint) from public, anon;
grant execute on function private.can_see_message(bigint) to authenticated;

create or replace function public.search_messages(p_room_id bigint, p_query text, p_before_id bigint)
returns table (id bigint, sender_id uuid, sender_name text, content text, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_q text := trim(coalesce(p_query, ''));
begin
  perform private.require_active_session();
  if not (private.is_room_member(p_room_id) or private.admin_can_view_room(p_room_id)) then
    raise exception 'CHAT_FORBIDDEN' using hint = '참여 중인 방이 아닙니다.';
  end if;
  if char_length(v_q) not between 1 and 50 then
    raise exception 'VALIDATION_FAILED' using hint = '검색어는 1~50자로 입력해 주세요.';
  end if;

  return query
  select m.id, m.sender_id, coalesce(p.nickname, p.username), m.content, m.created_at
  from public.messages m
  left join public.profiles p on p.id = m.sender_id
  where m.room_id = p_room_id
    and m.kind = 'user'
    and m.deleted_at is null
    and m.sticker is null
    and m.image_path is null
    and (p_before_id is null or m.id < p_before_id)
    -- 사용자가 입력한 \ % _ 는 글자 그대로
    and m.content ilike '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by m.id desc
  limit 20;
end;
$$;
revoke execute on function public.search_messages(bigint, text, bigint) from public, anon;
grant execute on function public.search_messages(bigint, text, bigint) to authenticated;

create or replace function public.admin_list_rooms(p_page int default 1, p_limit int default 20) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_page int := greatest(coalesce(p_page, 1), 1);
  v_items jsonb;
  v_total bigint;
begin
  perform private.require_admin();
  select count(*) into v_total from public.chat_rooms where not is_coach;
  select coalesce(jsonb_agg(t), '[]'::jsonb) into v_items from (
    select r.id, r.name, r.is_group as "isGroup", r.created_by as "createdBy",
           o.username as "ownerUsername",
           (select count(*) from public.chat_room_participants p where p.room_id = r.id) as "memberCount",
           r.created_at as "createdAt"
    from public.chat_rooms r
    left join public.profiles o on o.id = r.created_by
    where not r.is_coach
    order by r.id desc
    limit v_limit offset (v_page - 1) * v_limit
  ) t;
  return jsonb_build_object('items', v_items, 'total', v_total, 'page', v_page, 'limit', v_limit);
end;
$$;
revoke execute on function public.admin_list_rooms(int, int) from public, anon;
grant execute on function public.admin_list_rooms(int, int) to authenticated;

create or replace function public.admin_list_webhooks() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'webhooks', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'roomId', w.room_id, 'roomName', r.name,
                                          'createdAt', w.created_at, 'lastUsedAt', w.last_used_at) order by w.id desc)
      from private.webhooks w join public.chat_rooms r on r.id = w.room_id), '[]'::jsonb),
    'rooms', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name,
                                          'memberCount', (select count(*) from public.chat_room_participants p where p.room_id = r.id))
                       order by r.id desc)
      from public.chat_rooms r where r.is_group and not r.is_coach), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.admin_list_webhooks() from public, anon;
grant execute on function public.admin_list_webhooks() to authenticated;

-- ============ 잠긴 방: 초대·강퇴·공지·투표·웹훅 거절 ============
create or replace function public.invite_to_room(p_room_id bigint, p_usernames text[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_names text[];
  v_ids uuid[];
  v_added text[];
begin
  perform private.require_active_session();
  if not private.is_room_member(p_room_id) then
    raise exception 'CHAT_FORBIDDEN' using hint = '참여 중인 방이 아닙니다.';
  end if;
  if not (select is_group from public.chat_rooms where id = p_room_id) then
    raise exception 'ROOM_INVALID_PARTICIPANTS' using hint = '1:1 채팅방에는 초대할 수 없어요.';
  end if;
  if (select is_coach from public.chat_rooms where id = p_room_id) then
    raise exception 'VALIDATION_FAILED' using hint = 'AI 코치 방에서는 할 수 없어요.';
  end if;

  select coalesce(array_agg(distinct lower(trim(u))), '{}')
  into v_names
  from unnest(coalesce(p_usernames, '{}'::text[])) as u
  where trim(u) <> '';
  select coalesce(array_agg(p.id), '{}') into v_ids from public.profiles p where p.username = any(v_names) and not p.is_bot;
  if cardinality(v_names) = 0 or cardinality(v_ids) <> cardinality(v_names) then
    raise exception 'ROOM_INVALID_PARTICIPANTS' using hint = '존재하지 않는 사용자가 포함되어 있습니다.';
  end if;

  with added as (
    insert into public.chat_room_participants (room_id, user_id)
    select p_room_id, uid from unnest(v_ids) as uid
    on conflict do nothing
    returning user_id
  )
  select array_agg(private.display_name(user_id) order by private.display_name(user_id)) into v_added from added;
  if v_added is not null then
    perform private.add_system_message(p_room_id,
      private.display_name(auth.uid()) || '님이 ' || array_to_string(v_added, ', ') || '님을 초대했어요');
  end if;
end;
$$;
revoke execute on function public.invite_to_room(bigint, text[]) from public, anon;
grant execute on function public.invite_to_room(bigint, text[]) to authenticated;

create or replace function public.kick_member(p_room_id bigint, p_user_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.chat_rooms;
begin
  perform private.require_active_session();
  select * into v_room from public.chat_rooms where id = p_room_id;
  if not found then
    raise exception 'CHAT_ROOM_NOT_FOUND' using hint = '방을 찾을 수 없습니다.';
  end if;
  if v_room.is_coach then
    raise exception 'VALIDATION_FAILED' using hint = 'AI 코치 방에서는 할 수 없어요.';
  end if;
  if p_user_id = auth.uid()
     or not v_room.is_group
     or not (coalesce(v_room.created_by = auth.uid(), false) or private.is_admin()) then
    raise exception 'ROOM_KICK_FORBIDDEN' using hint = '강퇴할 권한이 없습니다.';
  end if;
  delete from public.chat_room_participants where room_id = p_room_id and user_id = p_user_id;
  if not found then
    raise exception 'CHAT_FORBIDDEN' using hint = '방 참여자가 아닙니다.';
  end if;
  perform private.add_system_message(p_room_id,
    private.display_name(auth.uid()) || '님이 ' || private.display_name(p_user_id) || '님을 내보냈어요');
end;
$$;
revoke execute on function public.kick_member(bigint, uuid) from public, anon;
grant execute on function public.kick_member(bigint, uuid) to authenticated;

create or replace function public.set_room_notice(p_room_id bigint, p_message_id bigint) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_msg public.messages;
begin
  perform private.require_active_session();
  if not private.is_room_member(p_room_id) then
    raise exception 'CHAT_FORBIDDEN' using hint = '참여 중인 방이 아닙니다.';
  end if;
  if (select is_coach from public.chat_rooms where id = p_room_id) then
    raise exception 'VALIDATION_FAILED' using hint = 'AI 코치 방에서는 할 수 없어요.';
  end if;
  if p_message_id is not null then
    select * into v_msg from public.messages where id = p_message_id;
    if not found or v_msg.room_id <> p_room_id or v_msg.deleted_at is not null then
      raise exception 'MESSAGE_NOT_FOUND' using hint = '메시지를 찾을 수 없습니다.';
    end if;
    if v_msg.kind <> 'user' or v_msg.sticker is not null or v_msg.image_path is not null or v_msg.poll_id is not null then
      raise exception 'VALIDATION_FAILED' using hint = '글 메시지만 공지로 등록할 수 있어요.';
    end if;
  end if;

  update public.chat_rooms set notice_message_id = p_message_id where id = p_room_id;
  perform private.add_system_message(p_room_id,
    private.display_name(auth.uid()) || case when p_message_id is null then '님이 공지를 내렸어요' else '님이 공지를 등록했어요' end);
  perform private.broadcast('room:' || p_room_id, 'notice_updated',
    jsonb_build_object('roomId', p_room_id, 'messageId', p_message_id));
end;
$$;
revoke execute on function public.set_room_notice(bigint, bigint) from public, anon;
grant execute on function public.set_room_notice(bigint, bigint) to authenticated;

create or replace function public.create_poll(
  p_room_id bigint, p_question text, p_options text[],
  p_multiple boolean, p_anonymous boolean, p_allow_add boolean, p_closes_at timestamptz
) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_question text := private.normalize_label(coalesce(p_question, ''));
  v_options text[];
  v_poll_id bigint;
  v_message_id bigint;
begin
  perform private.require_active_session();
  if not private.is_room_member(p_room_id) then
    raise exception 'CHAT_FORBIDDEN' using hint = '참여 중인 방이 아닙니다.';
  end if;
  if (select is_coach from public.chat_rooms where id = p_room_id) then
    raise exception 'VALIDATION_FAILED' using hint = 'AI 코치 방에서는 할 수 없어요.';
  end if;
  if char_length(v_question) not between 1 and 100 then
    raise exception 'VALIDATION_FAILED' using hint = '질문은 1~100자여야 해요.';
  end if;
  -- 정리 → 빈 값 제거 → 대소문자 무시 중복 제거(첫 등장 유지)
  select coalesce(array_agg(label order by ord), '{}') into v_options
  from (
    select distinct on (lower(label)) label, ord
    from (select private.normalize_label(x) as label, ord
          from unnest(coalesce(p_options, '{}')) with ordinality as t(x, ord)) s
    where label <> ''
    order by lower(label), ord
  ) d;
  if cardinality(v_options) not between 2 and 20 then
    raise exception 'VALIDATION_FAILED' using hint = '항목은 2~20개여야 해요.';
  end if;
  if exists (select 1 from unnest(v_options) l where char_length(l) > 50) then
    raise exception 'VALIDATION_FAILED' using hint = '항목은 50자까지 쓸 수 있어요.';
  end if;
  if p_closes_at is not null and p_closes_at < now() + interval '1 minute' then
    raise exception 'VALIDATION_FAILED' using hint = '마감 시각은 1분 뒤부터 고를 수 있어요.';
  end if;

  insert into public.polls (room_id, creator_id, question, multiple, anonymous, allow_add, closes_at)
  values (p_room_id, auth.uid(), v_question, coalesce(p_multiple, false), coalesce(p_anonymous, false),
          coalesce(p_allow_add, false), p_closes_at)
  returning id into v_poll_id;
  insert into public.poll_options (poll_id, label, added_by)
  select v_poll_id, l, auth.uid() from unnest(v_options) with ordinality as t(l, ord) order by ord;
  -- 메시지 insert 트리거가 기존처럼 broadcast·푸시를 처리한다
  insert into public.messages (room_id, sender_id, content, poll_id)
  values (p_room_id, auth.uid(), '(투표) ' || v_question, v_poll_id)
  returning id into v_message_id;
  return v_message_id;
end;
$$;
revoke execute on function public.create_poll(bigint, text, text[], boolean, boolean, boolean, timestamptz) from public, anon;
grant execute on function public.create_poll(bigint, text, text[], boolean, boolean, boolean, timestamptz) to authenticated;

-- 새 방을 만드는 create_webhook(p_name, p_usernames)은 코치 방이 될 수 없으므로 그대로 둔다.
-- admin_create_webhook은 이 함수를 부르므로 함께 막힌다.
create or replace function public.create_webhook(p_name text, p_room_id bigint) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := private.webhook_name(p_name);
  v_room public.chat_rooms;
begin
  select * into v_room from public.chat_rooms where id = p_room_id for update;
  if not coalesce(v_room.is_group, false) then
    raise exception 'VALIDATION_FAILED' using hint = '그룹 채팅방에만 웹훅을 만들 수 있습니다.';
  end if;
  if v_room.is_coach then
    raise exception 'VALIDATION_FAILED' using hint = 'AI 코치 방에서는 할 수 없어요.';
  end if;
  return private.attach_webhook(p_room_id, v_name);
end;
$$;
revoke execute on function public.create_webhook(text, bigint) from public, anon, authenticated, service_role;
