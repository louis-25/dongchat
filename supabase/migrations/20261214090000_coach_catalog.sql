-- AI 코치 1: 한국 날짜 헬퍼, 동작 카드(movements), 와드(wods)

create or replace function private.kst_today() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'Asia/Seoul')::date; $$;
revoke execute on function private.kst_today() from public, anon, authenticated;

create table public.movements (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name_ko text not null,
  name_en text not null,
  aliases text[] not null default '{}',
  category text not null check (category in ('weightlifting', 'gymnastics', 'monostructural', 'accessory', 'mobility')),
  measure text not null check (measure in ('weight_reps', 'reps', 'time', 'distance', 'calories')),
  cue text not null check (char_length(cue) between 1 and 80),
  video_url text check (video_url is null or video_url ~ '^https://')
);
alter table public.movements enable row level security;
revoke all on table public.movements from anon, authenticated;
grant select on table public.movements to authenticated;
create policy movements_select on public.movements for select to authenticated
  using ((select private.is_active_session()));

create table public.wods (
  wod_date date primary key,
  is_rest boolean not null default false,
  title text check (char_length(title) between 1 and 40),
  content text check (char_length(content) between 1 and 2000),
  created_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  check ((is_rest and title is null and content is null) or (not is_rest and title is not null and content is not null))
);
alter table public.wods enable row level security;
revoke all on table public.wods from anon, authenticated;
grant select on table public.wods to authenticated;
create policy wods_select on public.wods for select to authenticated
  using ((select private.is_active_session()));
create trigger wods_set_updated_at before update on public.wods
  for each row execute function private.set_updated_at();

create or replace function public.admin_upsert_wods(p_week_start date, p_items jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_item jsonb;
  v_date date;
  v_rest boolean;
  v_title text;
  v_content text;
  v_seen date[] := '{}';
begin
  perform private.require_admin();
  if p_week_start is null or extract(isodow from p_week_start) <> 1 then
    raise exception 'VALIDATION_FAILED' using hint = '주 시작일은 월요일이어야 합니다.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'VALIDATION_FAILED' using hint = '와드 목록 형식이 올바르지 않습니다.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object' or jsonb_typeof(v_item -> 'date') <> 'string' then
      raise exception 'VALIDATION_FAILED' using hint = '와드 항목 형식이 올바르지 않습니다.';
    end if;
    begin
      v_date := (v_item ->> 'date')::date;
    exception when others then
      raise exception 'VALIDATION_FAILED' using hint = '날짜 형식이 올바르지 않습니다.';
    end;
    if v_date < p_week_start or v_date > p_week_start + 6 then
      raise exception 'VALIDATION_FAILED' using hint = '날짜가 그 주 안에 있어야 합니다.';
    end if;
    if v_date = any (v_seen) then
      raise exception 'VALIDATION_FAILED' using hint = '같은 날짜가 중복되었습니다.';
    end if;
    v_seen := v_seen || v_date;

    v_rest := coalesce(v_item ->> 'isRest', 'false') = 'true';
    v_title := nullif(btrim(v_item ->> 'title'), '');
    v_content := nullif(btrim(v_item ->> 'content'), '');
    if v_rest and (v_title is not null or v_content is not null) then
      raise exception 'VALIDATION_FAILED' using hint = '휴식일에는 제목·내용을 넣을 수 없습니다.';
    end if;
    if not v_rest and (v_title is null or char_length(v_title) > 40
                       or v_content is null or char_length(v_content) > 2000) then
      raise exception 'VALIDATION_FAILED' using hint = '제목은 1~40자, 내용은 1~2,000자여야 합니다.';
    end if;

    insert into public.wods (wod_date, is_rest, title, content, created_by)
    values (v_date, v_rest, v_title, v_content, auth.uid())
    on conflict (wod_date) do update
      set is_rest = excluded.is_rest, title = excluded.title, content = excluded.content;
  end loop;

  delete from public.wods
  where wod_date between p_week_start and p_week_start + 6 and wod_date <> all (v_seen);
end;
$$;
revoke execute on function public.admin_upsert_wods(date, jsonb) from public, anon;
grant execute on function public.admin_upsert_wods(date, jsonb) to authenticated;
