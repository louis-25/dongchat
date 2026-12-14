# AI 코치(와드 기반 개인 운동 계획) 설계

상태: 초안 (2026-12-14) · 기준 문서: `2026-10-13-supabase-migration-design.md`, `2026-10-23-webhooks-design.md`(봇 계정)

## 1. 의도

박스 회원이 매주 코치와 1:1(또는 소그룹)로 훈련하는 경험을 앱에서 낸다. 실제 코치 대신 **AI 코치**가 회원별 상황(경력·목표·부상·기록·메모)을 보고, 박스가 올린 그 주 와드(WOD)에 맞춰 **다음 날 보강 운동 계획**을 짜서 채팅으로 보내 준다.

- 사용자: 박스 회원(이 앱 사용자 전체 = 한 박스). 와드 등록은 관리자.
- 성공: 회원이 운동 직후 30초 안에 기록하고, 다음 날 받은 계획이 "내 어제 기록·메모를 읽은 코치"처럼 느껴진다.

### 목표
- 관리자가 한 주의 와드를 날짜별로 등록한다.
- 회원이 처음 한 번 코칭 프로필(경력·목표·부상·1RM·주당 출석)을 입력한다.
- 회원이 **운동 탭**에서 동작 카드를 검색·선택해 그날 기록(무게·횟수·시간 등 + 체감 강도 + 메모)을 남긴다.
- 기록을 저장하면 AI 코치가 다음 날 계획을 만들어 **코치 봇과의 1:1 방**에 메시지(계획 카드)로 보낸다. 푸시도 기존 경로로 간다.
- 코치 방에서 회원이 남긴 말(예: "어깨가 좀 아파요")은 다음 계획에 반영된다.
- 동작 카드마다 단순한 그림(시작/끝 두 장을 번갈아 보여 움직임 표현) + "영상 보기" 링크.
- 1:N: 관리자가 지정한 박스 단체방에, 와드를 등록하면 코치 봇이 그 주 와드와 주간 포인트를 한 번 올린다.

### 비목표 (YAGNI)
- 코치 방에서 실시간 AI 대화(질문에 바로 답장). 회원 메시지는 다음 계획 생성 때 읽기만 한다.
- 여러 박스(멀티 테넌트), 사람 코치용 화면, 코치가 계획을 손으로 고치는 기능.
- 실사 GIF·유료 운동 DB, 동영상 업로드.
- 기록 통계 차트·PR 그래프(지난 기록 목록만).
- 와드 자동 파싱(와드는 자유 텍스트, 해석은 AI 몫).

### 반목표 (이러면 실패)
- 부상을 적은 회원에게 그 부위에 부담 주는 동작을 그대로 처방한다.
- 기록·메모와 무관한 판에 박힌 계획(매일 비슷한 문장).
- 기록이 귀찮아서(탭이 많아서) 회원이 안 남긴다.
- 의료 조언처럼 말한다. 통증이 반복·심하면 쉬고 전문가 상담을 권한다.

## 2. 고른 방법과 다른 방법

| 방법 | 내용 | 결과 |
|---|---|---|
| A. 채팅 안에서 전부 | 코치 방 입력창 "+"에서 기록, 코치가 답장 | 코칭 느낌은 최고지만 카드 검색·지난 기록 보기가 불편 → 탈락 |
| B. 운동 탭만 | 탭 안에서 계획·기록·카드·기록 보기, 알림은 푸시만 | 기록 앱처럼 느껴져 "코칭" 의도와 어긋남 → 탈락 |
| **C. 섞기 (선택)** | 기록·카드·지난 기록은 **운동 탭**, 계획은 **코치 봇 메시지** | 사용자 선택. 만들 게 가장 많지만 두 요구(쉬운 기록, 코칭 느낌)를 모두 충족 |

동작 이미지: 직접 그린 SVG(사용자 선택) + 영상 링크. 유료 GIF DB는 비용·라이선스·크로스핏 동작 누락 때문에, 링크만은 카드에서 바로 안 보여서 뺐다.

## 3. 코칭 규칙 (AI 지침의 뼈대)

"최고의 크로스핏 코치"로서 사용자에게 제안해 승인받은 내용이다.

### 3.1 코칭 프로필 (`coach_profiles`, 회원당 1행)
- 경력: `beginner`(6개월 미만) / `intermediate` / `advanced`
- 목표 하나: `strength` / `conditioning` / `weight_loss` / `gymnastics`
- 부상·불편 부위(복수): `shoulder` `lower_back` `knee` `wrist` `elbow` `hip` `ankle` `neck` + 메모(0~200자)
- 1RM(kg, 선택): back_squat, deadlift, clean, snatch, strict_press. 비우면 기록에서 추정.
- 주당 출석 일수 1~7

### 3.2 계획에 들어가는 것
1. 그날 와드의 의도와 이 회원 맞춤 스케일링(무게·동작 대체)
2. 보강 운동 2~4개: 동작·세트·횟수·무게(1RM 대비 % 또는 kg)·한 줄 팁
3. 회복/가동성 1개
4. 피드백 한 줄(기록 변화, 메모에 대한 반응)

### 3.3 판단 규칙
- 부상 부위에 부담 주는 동작은 대체 동작으로. 통증 메모가 이틀 이상 이어지면 강도를 크게 낮추고 휴식·전문가 상담을 권한다.
- 이번 주 와드에서 빠진 패턴(밀기/당기기, 힌지/스쿼트, 단관절, 유산소)을 보강으로 채운다.
- 체감 강도: "힘들었다/못 끝냄"이 2회 이상 이어지면 보강량·무게를 낮추고, "쉬웠다"가 이어지면 올린다.
- 목표 방향으로 주 단위 점진 과부하(예: 풀업 목표면 밴드 → 네거티브 → 킵핑 단계).
- 다음 날이 휴식일(와드 없음)이면 가동성·가벼운 유산소 위주.

## 4. 데이터 모델

모든 public 테이블 RLS, 명시적 GRANT/REVOKE(AGENTS.md 규칙). 날짜는 `Asia/Seoul` 기준 `date`.

### 4.1 `public.movements` (동작 카드, seed로 채움)
| 칼럼 | 비고 |
|---|---|
| id bigint identity PK | |
| slug text unique | `back-squat` — 그림 파일 이름, AI 출력에서 참조 |
| name_ko, name_en text | 검색 대상 |
| aliases text[] | 검색용 별칭(예: "백스쿼트", "BS") |
| category text | `weightlifting` `gymnastics` `monostructural` `accessory` `mobility` |
| measure text | 기록 방식: `weight_reps` `reps` `time` `distance` `calories` |
| video_url text | 영상 링크 |

- 읽기: 활성 세션 사용자 전체. 쓰기: 없음(마이그레이션/seed만).
- 약 80개: 크로스핏 기본 동작(올림픽 리프팅·파워리프팅·체조·유산소 기계) + 보강·가동성 동작.

### 4.2 `public.wods`
- `wod_date date PK`, `is_rest boolean not null default false`, `title text`, `content text`(자유 텍스트 1~2,000자, 휴식일이면 null), `created_by`, `updated_at`.
- 읽기: 활성 세션 전체. 쓰기: `private.is_admin()`만(RPC `admin_upsert_wods(p_week_start date, p_items jsonb)` — 한 주 7일을 한 번에).
- 세 가지 상태 *(설계자 판단)*: 와드 행 / 휴식일 행(`is_rest`) / **행 없음 = 아직 안 올림**. 행이 없으면 AI는 "내일 와드는 아직 안 나왔어요"라고 말하고 이번 주 부족한 패턴 위주로 보강만 짠다. 와드가 나중에 올라와도 이미 만든 계획은 다시 만들지 않는다(회원은 "오늘 계획 받기"로 다시 받을 수 있고 하루 한도에 포함).

### 4.3 `public.coach_profiles`
- `user_id uuid PK → profiles`, 3.1의 항목, `coach_room_id bigint → chat_rooms`, `updated_at`.
- 본인만 읽기/쓰기(RPC `upsert_coach_profile`). 처음 저장할 때 코치 방을 만든다(§5.1).

### 4.4 `public.workout_logs` / `public.workout_log_entries`
- `workout_logs`: id, user_id, `log_date date`, `rpe text`(`easy` `moderate` `hard` `failed`), `memo text`(0~500), `wod_done boolean`, `wod_result text`(예: "12:34", "5R+3", 0~50자), `created_at`. `unique(user_id, log_date)` — 하루 1개, 다시 저장하면 덮어쓴다.
- `workout_log_entries`: id, log_id → cascade, movement_id, `position int`, `sets int`, `reps int`, `weight_kg numeric(5,1)`, `duration_sec int`, `distance_m int`, `calories int`(measure에 맞는 칸만 채움, 나머지 null).
- 본인만 읽기. 쓰기는 RPC `save_workout_log(p_date, p_rpe, p_memo, p_wod_done, p_wod_result, p_entries jsonb)` — 한 트랜잭션에 로그+항목 교체.
- 기록 날짜는 오늘·어제만(늦게 기록하는 경우).

### 4.5 `public.coach_plans`
- id, user_id, `plan_date date`, `plan jsonb`(§6.3 형식), `model text`, `created_at`. `unique(user_id, plan_date)`.
- 본인만 읽기. 쓰기는 Edge Function(service role)만.
- `messages.coach_plan_id bigint → coach_plans`(nullable) — 투표의 `poll_id`와 같은 방식. 계획 메시지는 일반 `kind 'user'` 메시지(보낸 사람 = 코치 봇, content = 계획 요약 텍스트)라 목록·푸시·검색이 그대로 동작한다. 실시간 페이로드에 `coachPlanId`를 싣는다.

### 4.6 설정
- `private.coach_settings`(1행): `coach_bot_id uuid`, `box_room_id bigint null`(1:N용 단체방). 관리자 RPC로 단체방 지정.

## 5. 코치 봇과 방

### 5.1 코치 봇
- 마이그레이션에서 봇 계정 하나를 만든다(웹훅 설계 §2.1 방식: `auth.users` 직접 insert, `is_bot = true`, 닉네임 "AI 코치"). 웹훅 토큰은 만들지 않는다.
- 회원이 코칭 프로필을 처음 저장하면 **그룹 방**(봇은 1:1 방에 못 들어감, 웹훅 설계 §2.3) "AI 코치"를 만들고 회원 + 봇을 넣는다. `coach_profiles.coach_room_id`에 저장.
- 코치 방은 **잠긴 방** *(설계자 판단 — 부상·기록이 담긴 계획을 남이 보지 않게)*: `chat_rooms.is_coach boolean`을 두고 초대·이름 바꾸기·공지·방장 넘기기 RPC가 `VALIDATION_FAILED`로 거절, 클라는 방 메뉴에서 해당 항목을 숨긴다. 나가기만 허용. §6.1의 회원 메시지는 `sender_id = 회원`으로 거른다.
- 회원이 코치 방을 나가면 `coach_room_id`가 끊긴다(방 삭제 cascade → set null). 다음 프로필 저장 또는 운동 탭 진입 때 다시 만든다.
- 1:N: `box_room_id`가 지정돼 있으면 봇을 그 방 멤버로 넣는다.

### 5.2 계획 생성 시점
- `save_workout_log` 저장 → DB 트리거가 pg_net으로 Edge Function `coach`를 부른다(`send-push`와 같은 `x-webhook-secret` 패턴).
- 계획 날짜 = 기록 날짜 + 1일. 같은 날 다시 저장하면 다시 만든다. 단 회원당 하루 생성 3회까지(비용 보호), 넘으면 기록만 저장.
- 운동 탭의 "오늘 계획 받기" 버튼: 기록이 없는 날(쉬었거나 기록을 깜빡함)을 위해 오늘 날짜 계획을 바로 요청(같은 3회 한도).
- 1:N 단체방 주간 메시지 *(설계자 판단)*: 그 주 와드를 **처음** 저장할 때 한 번만, AI 없이 DB 함수가 정해진 틀(요일별 제목 목록 + "운동 탭에서 기록하면 코치가 개인 계획을 보내드려요")로 봇 이름으로 올린다. 수정해도 다시 보내지 않는다(`wod_weeks(week_start PK, announced_at)`로 기록).

## 6. Edge Function `coach`

- `verify_jwt = false`, `x-webhook-secret` 검증(`COACH_WEBHOOK_SECRET`). "오늘 계획 받기"는 사용자 JWT로 부르는 RPC가 같은 pg_net 경로를 태운다(클라가 함수에 직접 비밀을 갖지 않음).
- 비밀: `ANTHROPIC_API_KEY`, `COACH_WEBHOOK_SECRET` — Supabase secrets에만. Vercel에 넣지 않는다.
- 모델: `claude-sonnet-5-5`(비용·품질 균형). 상수 하나로 둔다.

### 6.1 넘기는 맥락
- 코칭 프로필
- 최근 14일 기록(항목·체감 강도·메모·와드 결과)
- 이번 주 + 다음 날 와드
- 최근 7일 코치 방에서 회원이 보낸 메시지(최대 20개)
- 최근 3개 계획(같은 말 반복 방지)
- 동작 목록(slug, 이름, category) — 보강 동작은 이 안에서만 고르게 한다

### 6.2 지침
§3의 규칙 + 말투(친근한 존댓말, 짧게) + 의료 표현 금지/통증 시 휴식·상담 권유.

### 6.3 출력 (구조화 JSON, 스키마 검증)
```json
{
  "headline": "어제 데드리프트 메모 보고 허리 쪽은 쉬어갈게요",
  "wod_scaling": "스러스터 30kg → 20kg, 풀업은 밴드로",
  "accessories": [
    { "movement": "bird-dog", "sets": 3, "reps": "10/10", "load": null, "tip": "허리 중립" }
  ],
  "mobility": { "movement": "cat-cow", "duration": "2분" },
  "feedback": "지난주보다 백스쿼트 5kg 올랐어요"
}
```
- `movement`가 목록에 없으면 그 항목을 버린다(그림 없는 카드 방지). 보강이 0개가 되면 1회 재시도.
- 실패(API 오류·스키마 불일치 2회): 메시지 안 보냄, 운동 탭에 "계획을 못 만들었어요 · 다시 시도".

### 6.4 저장·전송
`coach_plans` upsert → 코치 방에 `messages` insert(`sender_id` = 봇, `coach_plan_id`, content = headline). 기존 트리거가 실시간·방 목록·푸시를 처리.

## 7. 화면

### 7.1 운동 탭 (`/chat/workout`, 하단 탭에 "운동" 추가)
```
┌ 운동 ───────────────────────┐
│ 오늘 12/15 (화) 와드          │
│  "Fran" 21-15-9 스러스터·풀업 │
│ ── 오늘 계획 ──              │
│  [버드독 그림] 3×10/10        │
│  [글루트브릿지] 3×15          │
│  [오늘 계획 받기] (없을 때)    │
│ [＋ 오늘 운동 기록하기]        │
│ 지난 기록 ▸                   │
└─────────────────────────────┘
```
- 첫 진입 때 코칭 프로필이 없으면 프로필 시트부터(1분, 건너뛰기 불가 — 계획 품질의 기반).

### 7.2 기록 시트
1. 동작 카드 그리드(그림 + 이름), 위에 검색창(이름·별칭·영문, 띄어쓰기 무시). 카테고리 칩 필터. 최근 쓴 동작 먼저.
2. 카드를 누르면 아래 목록에 추가되고 measure에 맞는 입력 칸(무게·횟수 등)이 열린다. 직전 기록 값을 미리 채운다.
3. "오늘 와드 했어요" 토글 + 결과 한 칸.
4. 체감 강도 4버튼 + 메모(선택) → 저장.

### 7.3 동작 카드 상세
- 그림 2장을 0.6초 간격으로 번갈아(CSS 애니메이션, `prefers-reduced-motion`이면 첫 장 고정), 이름, 한 줄 요령, "영상 보기"(새 창).

### 7.4 코치 방의 계획 카드
- `MessageBubble`에서 `coachPlanId`가 있으면 `PollCard`처럼 `CoachPlanCard`를 그린다: headline, 스케일링, 동작 카드 행(그림 썸네일), 피드백, [오늘 운동 기록하기 ▸](운동 탭 기록 시트로).

### 7.5 관리자 화면 (`/admin/wods`)
- 주 선택(월~일 7칸), 칸마다 제목·내용 입력, 저장. 박스 단체방 지정 드롭다운.

## 8. 동작 그림
- `client/public/movements/<slug>-a.svg`, `<slug>-b.svg`(시작/끝). 막대 인형, 같은 선 굵기·비율·색(`currentColor`라 테마 대응), 바·덤벨·케틀벨·박스·링 같은 도구는 단순 도형.
- 그림이 없는 slug는 카테고리 아이콘으로 대체(빌더가 단계적으로 채울 수 있게).
- 영상 링크: 기본은 YouTube 검색 URL(`https://www.youtube.com/results?search_query=<name_en>+crossfit`) — 영상이 사라져 링크가 죽지 않는다. 특정 영상을 고르면 `video_url`에 넣는다.

## 9. 에러 코드 (스펙 §5.5에 추가)
- `COACH_PROFILE_REQUIRED`: 프로필 없이 기록·계획 요청
- `COACH_DAILY_LIMIT`: 하루 생성 한도 초과("오늘은 계획을 더 만들 수 없어요")
- `VALIDATION_FAILED`: 기존 재사용(날짜 범위·길이·measure 불일치)

## 10. 개인정보
- 부상·운동 기록을 AI 계획을 위해 Anthropic API로 보낸다는 안내를 코칭 프로필 시트에 한 줄로. 이름·이메일은 보내지 않는다(닉네임도 안 보냄, "회원"으로).

## 11. 테스트
- pgTAP: 동작 읽기 권한, 와드 관리자만 쓰기, 프로필 본인만, 첫 프로필 저장 시 코치 방 생성(봇 포함, 그룹 방), 기록 저장·덮어쓰기·날짜 범위, 다른 사람 기록 못 봄, 계획 쓰기 service role만, `coach_plan_id` 메시지 실시간 페이로드, 하루 한도.
- Deno: 출력 검증(없는 slug 버림·스키마 실패), 맥락 조립.
- node: 동작 검색(별칭·띄어쓰기·영문), measure별 입력 검증.
- 수동: 로컬에서 실제 API 키로 프로필 3종(초보+허리, 중급+체조 목표, 상급+근력) 계획을 뽑아 §3 규칙대로 나오는지 읽어 본다.

## 12. 빌더에게 맡기는 것
- 동작 80개의 정확한 목록, 별칭, 그림 세부.
- 프롬프트 문구, Claude 구조화 출력 방식(context7로 최신 API 확인).
- 화면 세부 스타일(`/frontend-design` 참고), 컴포넌트 분리.
- 맥락 길이 조절(기록이 많을 때 요약 방식).
