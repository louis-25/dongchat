import type { CoachRequest, CoachRequestStatus, Movement, MovementCategory, Rpe, WorkoutEntryInput, WorkoutLog } from "../types/domain.ts";

// 운동 탭 표시 규칙(순수 함수, 단위 테스트).

export const STALE_PENDING_MS = 3 * 60 * 1000;

// 'YYYY-MM-DD' + n일
export const addDays = (date: string, n: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// 그 날짜가 속한 주의 월요일(KST 날짜 문자열 기준)
export const mondayOf = (date: string): string => {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0=일
  return addDays(date, dow === 0 ? -6 : 1 - dow);
};

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];
// '2026-12-15' → '12/15 (화)'
export const shortDate = (date: string): string => {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} (${WEEKDAY[d.getUTCDay()]})`;
};

// 한도에 걸린 요청은 DB에 pending으로 남을 수 있다 → 3분 지나면 실패로 본다.
export const requestStatus = (r: CoachRequest, nowMs: number): CoachRequestStatus =>
  r.status === "pending" && nowMs - new Date(r.createdAt).getTime() > STALE_PENDING_MS ? "failed" : r.status;

// 최근 기록에 나온 동작 먼저(가장 최근 순), 나머지는 원래(카탈로그) 순서. logs는 최신 먼저.
export const recentFirst = (movements: Movement[], logs: WorkoutLog[]): Movement[] => {
  const rank = new Map<number, number>();
  for (const l of logs) for (const e of l.entries) if (!rank.has(e.movementId)) rank.set(e.movementId, rank.size);
  const r = (m: Movement) => rank.get(m.id) ?? Infinity;
  return movements.map((m, i) => ({ m, i })).sort((a, b) => r(a.m) - r(b.m) || a.i - b.i).map(({ m }) => m);
};

// 그 동작의 가장 최근 기록 값(미리 채우기). logs는 최신 먼저.
export const lastEntry = (logs: WorkoutLog[], movementId: number): WorkoutEntryInput | null => {
  for (const l of logs) {
    const e = l.entries.find((x) => x.movementId === movementId);
    if (e) return e;
  }
  return null;
};

export const RPE_LABEL: Record<Rpe, string> = { easy: "쉬웠다", moderate: "적당", hard: "힘들었다", failed: "못 끝냄" };

export const CATEGORY_LABEL: Record<MovementCategory, string> = {
  weightlifting: "웨이트", gymnastics: "체조", monostructural: "유산소", accessory: "보강", mobility: "가동성",
};

// 기록 한 줄 요약: '3×5회 · 80kg', '500m · 120초'
export const entrySummary = (e: WorkoutEntryInput): string =>
  [
    e.reps != null ? `${e.sets != null ? `${e.sets}×` : ""}${e.reps}회` : e.sets != null ? `${e.sets}세트` : null,
    e.weightKg != null ? `${e.weightKg}kg` : null,
    e.distanceM != null ? `${e.distanceM}m` : null,
    e.calories != null ? `${e.calories}cal` : null,
    e.durationSec != null ? `${e.durationSec}초` : null,
  ].filter(Boolean).join(" · ");
