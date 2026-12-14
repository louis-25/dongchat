// 앱 도메인 타입. 백엔드(Supabase/NestJS)와 무관한 계약이며 services/가 이 타입으로 변환해 반환한다.
import type { Reaction } from "../lib/reactions.ts";
export type DomainError = { code: string; message: string };

export type AuthUser = {
  id: string;
  username: string;
  nickname: string | null;
  avatarUrl: string | null;
  statusMessage: string | null;
  isAdmin: boolean;
};

export type Profile = {
  id: string;
  username: string;
  nickname: string | null;
  avatarUrl: string | null;
  statusMessage: string | null;
  isBot?: boolean; // 웹훅 봇: 읽음 표시를 하지 않으므로 안 읽은 인원 수에서 뺀다
};

// id = friends 행 id, user = 상대방
export type Friend = { id: number; user: Profile };
export type FriendRequest = { id: number; requester: Profile; createdAt: string };
export type FriendAction = "ACCEPT" | "BLOCK";

export type Participant = { user: Profile; joinedAt: string; lastReadMessageId: number | null };
// ownerId = 방장(chat_rooms.created_by). 방장이 나가면 DB가 다음 멤버로 승계한다.
export type Room = {
  id: number;
  name: string | null;
  isGroup: boolean;
  ownerId: string | null;
  isCoach: boolean; // AI 코치 방(1:1, 봇 + 회원)
  participants: Participant[];
};

// 채팅 목록 한 줄(list_my_rooms). 참여자·표시 이름은 Room(listRooms)과 합쳐서 쓴다.
export type RoomSummary = {
  id: number;
  name: string | null;
  isGroup: boolean;
  createdAt: string;
  memberCount: number;
  lastMessage: { id: number; content: string; sticker: string | null; deleted: boolean; senderId: string | null; at: string } | null;
  unreadCount: number;
  muted: boolean; // 내 알림 끄기(푸시·인앱 알림 없음, 안 읽은 수는 그대로)
};

export const displayName = (p: { username: string; nickname: string | null }): string => p.nickname ?? p.username;

export const roomTitle = (room: Room, me: string): string =>
  room.name ??
  (room.participants
    .filter((p) => p.user.id !== me)
    .map((p) => displayName(p.user))
    .join(", ") ||
    "대화 상대 없음");

// 메시지 조회 한 번의 개수(최신 스냅샷·과거 페이지 공통)
export const MESSAGE_PAGE_SIZE = 30;

export type ChatMessage = {
  id: number;
  roomId: number;
  senderId: string | null; // 탈퇴 사용자·입장퇴장 안내는 null
  kind: "user" | "system"; // system = 단체방 입장·퇴장 안내(content가 안내 문장)
  content: string; // 삭제되면 "", 이모티콘이면 "(이모티콘)"
  sticker: string | null; // 이모티콘 id(lib/stickers.ts)
  imagePath: string | null; // 사진 첫 장(chat-images 버킷 경로, 화면은 서명 URL)
  imagePaths: string[]; // 사진 전부(1~10장), 사진이 아니면 []
  pollId: number | null; // 투표 메시지면 polls.id(content는 "(투표) 질문")
  coachPlanId: number | null; // 코치 계획 메시지면 coach_plans.id
  reactions: Reaction[];
  replyToId: number | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
};

// messages: id 오름차순. profiles: 발신자(방을 나간 사람 이름 표시용). replyTargets: 페이지 밖 답장 대상.
export type MessagePage = { messages: ChatMessage[]; profiles: Profile[]; replyTargets: ChatMessage[] };

// 투표(get_poll). voters: 고른 사람 표시 이름, 익명이면 []
export type PollOption = { id: number; label: string; count: number; voters: string[] }; // voters: 표시 이름, 익명이면 []
export type Poll = {
  id: number; roomId: number; messageId: number; creatorId: string | null; question: string;
  multiple: boolean; anonymous: boolean; allowAdd: boolean; closesAt: string | null; closed: boolean;
  voterCount: number; options: PollOption[]; myOptionIds: number[];
};
export type NewPoll = { question: string; options: string[]; multiple: boolean; anonymous: boolean; allowAdd: boolean; closesAt: string | null };

// 방 공지(방마다 글 메시지 하나)
export type RoomNotice = { messageId: number; content: string; senderId: string | null };

// 방 안 검색 결과(최신순 20개씩)
export type MessageSearchHit = { id: number; senderName: string; content: string; createdAt: string };
export const SEARCH_PAGE_SIZE = 20;

// Realtime 이벤트(스펙 §8.1). subscribed는 채널 구독 완료(최초·재연결) — 스냅샷 재조회 신호.
export type RoomEvent =
  | { type: "message"; roomId: number; message: ChatMessage }
  | { type: "message_edited"; roomId: number; id: number; content: string; editedAt: string }
  | { type: "message_deleted"; roomId: number; id: number }
  | { type: "read_update"; roomId: number; userId: string; lastReadMessageId: number }
  | { type: "member_removed"; roomId: number; userId: string }
  | { type: "profile_updated"; roomId: number; profile: Profile }
  | { type: "member_added"; roomId: number; userId: string }
  | { type: "reaction_updated"; roomId: number; messageId: number; userId: string; reaction: string | null }
  | { type: "notice_updated"; roomId: number; messageId: number | null }
  | { type: "poll_updated"; roomId: number; pollId: number }
  | { type: "subscribed"; roomId: number };

export type UserEvent =
  | { type: "member_added"; roomId: number; userId: string }
  | { type: "member_removed"; roomId: number; userId: string }
  | { type: "force_logout"; reason: string; sessionId?: string }
  | { type: "profile_updated"; profile: Profile }
  | { type: "coach_request_updated"; requestId: number; status: CoachRequestStatus; planDate: string };

// ---- 관리자 ----
export type Page<T> = { items: T[]; total: number; page: number; limit: number };

// admin_list_users jsonb 항목
export type AdminUser = {
  id: string;
  username: string;
  nickname: string | null;
  email: string | null;
  createdAt: string;
  isAdmin: boolean;
  bannedUntil: string | null; // 지난 시각이면 정상(해제 전 만료)
};

// admin_list_rooms jsonb 항목
export type AdminRoom = {
  id: number;
  name: string | null;
  isGroup: boolean;
  createdBy: string | null; // 방장
  ownerUsername: string | null;
  memberCount: number;
  createdAt: string;
};

// 수신 웹훅(관리자 화면). 토큰은 만들기·재발급 때만 받는다.
export type AdminWebhook = {
  id: number;
  name: string;
  roomId: number;
  roomName: string | null;
  createdAt: string;
  lastUsedAt: string | null;
};
export type AdminWebhookRoom = { id: number; name: string | null; memberCount: number };

export type UserSort = "created_at" | "username";
export type SortOrder = "asc" | "desc";
export type BanDuration = "1d" | "7d" | "30d" | "permanent";

// 영구 정지는 먼 미래 시각으로 표현한다(DB는 banned_until > now()로만 판정).
export const PERMANENT_BAN = "9999-12-31T00:00:00.000Z";
const BAN_DAYS: Record<Exclude<BanDuration, "permanent">, number> = { "1d": 1, "7d": 7, "30d": 30 };

export const banUntil = (d: BanDuration, now: Date = new Date()): Date =>
  d === "permanent" ? new Date(PERMANENT_BAN) : new Date(now.getTime() + BAN_DAYS[d] * 86_400_000);

export const isBanned = (bannedUntil: string | null, now: Date = new Date()): boolean =>
  bannedUntil !== null && new Date(bannedUntil).getTime() > now.getTime();

export const isPermanentBan = (bannedUntil: string | null): boolean =>
  bannedUntil !== null && new Date(bannedUntil).getUTCFullYear() >= 9999;

// ---- AI 코치 ----
export type MovementCategory = "weightlifting" | "gymnastics" | "monostructural" | "accessory" | "mobility";
export type Measure = "weight_reps" | "reps" | "time" | "distance" | "calories";
export type Movement = {
  id: number; slug: string; nameKo: string; nameEn: string; aliases: string[];
  category: MovementCategory; measure: Measure; cue: string; videoUrl: string | null;
};
// 휴식일이면 title·content = null. 행이 없으면 "아직 안 올림".
export type Wod = { date: string; isRest: boolean; title: string | null; content: string | null };

export type CoachLevel = "beginner" | "intermediate" | "advanced";
export type CoachGoal = "strength" | "conditioning" | "weight_loss" | "gymnastics";
export type Injury = "shoulder" | "lower_back" | "knee" | "wrist" | "elbow" | "hip" | "ankle" | "neck";
export type OneRmKey = "back_squat" | "deadlift" | "clean" | "snatch" | "strict_press";
export type CoachProfile = {
  level: CoachLevel; goal: CoachGoal; injuries: Injury[]; injuryNote: string | null;
  oneRm: Partial<Record<OneRmKey, number>>; daysPerWeek: number;
};

export type Rpe = "easy" | "moderate" | "hard" | "failed";
export type WorkoutEntryInput = {
  movementId: number; sets: number | null; reps: number | null; weightKg: number | null;
  durationSec: number | null; distanceM: number | null; calories: number | null;
};
export type WorkoutLogInput = {
  date: string; rpe: Rpe; memo: string | null; wodDone: boolean; wodResult: string | null; entries: WorkoutEntryInput[];
};
export type WorkoutLog = {
  id: number; date: string; rpe: Rpe; memo: string | null; wodDone: boolean; wodResult: string | null;
  entries: WorkoutEntryInput[];
};

export type CoachRequestStatus = "pending" | "done" | "failed";
export type CoachRequest = {
  id: number; requestDate: string; planDate: string; status: CoachRequestStatus; errorCode: string | null;
  createdAt: string; // 3분 넘은 pending은 화면에서 실패로 본다(DB는 다음 요청 때 TIMEOUT 처리)
};
export type CoachPlan = {
  headline: string;
  wodScaling: string | null;
  accessories: { movement: string; sets: number; reps: string | null; load: string | null; tip: string }[]; // movement = slug
  mobility: { movement: string; duration: string } | null;
  feedback: string;
};
