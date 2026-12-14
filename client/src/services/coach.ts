import { createClient } from "@/lib/supabase/client";
import type {
  CoachPlan, CoachProfile, CoachRequest, Injury, Movement, OneRmKey, Rpe, Wod, WorkoutEntryInput, WorkoutLog, WorkoutLogInput,
} from "@/types/domain";
import { toDomainError } from "./errors";

// AI 코치 경계. 테이블은 읽기만(RLS), 쓰기는 모두 RPC.
const db = () => createClient();

export async function listMovements(): Promise<Movement[]> {
  const { data, error } = await db().from("movements").select("id, slug, name_ko, name_en, aliases, category, measure, cue, video_url").order("id");
  if (error) throw toDomainError(error);
  return data.map((r) => ({
    id: r.id, slug: r.slug, nameKo: r.name_ko, nameEn: r.name_en, aliases: r.aliases,
    category: r.category as Movement["category"], measure: r.measure as Movement["measure"], cue: r.cue, videoUrl: r.video_url,
  }));
}

export async function listWods(from: string, to: string): Promise<Wod[]> {
  const { data, error } = await db().from("wods").select("wod_date, is_rest, title, content").gte("wod_date", from).lte("wod_date", to).order("wod_date");
  if (error) throw toDomainError(error);
  return data.map((r) => ({ date: r.wod_date, isRest: r.is_rest, title: r.title, content: r.content }));
}

export async function getCoachProfile(): Promise<CoachProfile | null> {
  const { data, error } = await db().from("coach_profiles").select("level, goal, injuries, injury_note, one_rm, days_per_week").maybeSingle();
  if (error) throw toDomainError(error);
  if (!data) return null;
  return {
    level: data.level as CoachProfile["level"], goal: data.goal as CoachProfile["goal"], injuries: data.injuries as Injury[],
    injuryNote: data.injury_note, oneRm: data.one_rm as Partial<Record<OneRmKey, number>>, daysPerWeek: data.days_per_week,
  };
}

// 반환: 코치 방 id
export async function upsertCoachProfile(p: CoachProfile): Promise<number> {
  const { data, error } = await db().rpc("upsert_coach_profile", {
    p_level: p.level, p_goal: p.goal, p_injuries: p.injuries, p_injury_note: p.injuryNote, p_one_rm: p.oneRm, p_days_per_week: p.daysPerWeek,
  });
  if (error) throw toDomainError(error);
  return data;
}

const entryToRpc = (e: WorkoutEntryInput) => ({
  movementId: e.movementId, sets: e.sets, reps: e.reps, weightKg: e.weightKg,
  durationSec: e.durationSec, distanceM: e.distanceM, calories: e.calories,
});

export async function saveWorkoutLog(input: WorkoutLogInput): Promise<{ logId: number; plan: "queued" | "limit" | "busy" }> {
  const { data, error } = await db().rpc("save_workout_log", {
    p_date: input.date, p_rpe: input.rpe, p_memo: input.memo, p_wod_done: input.wodDone, p_wod_result: input.wodResult,
    p_entries: input.entries.map(entryToRpc),
  });
  if (error) throw toDomainError(error);
  return data as unknown as { logId: number; plan: "queued" | "limit" | "busy" };
}

export async function listWorkoutLogs(limit: number): Promise<WorkoutLog[]> {
  const { data, error } = await db()
    .from("workout_logs")
    .select("id, log_date, rpe, memo, wod_done, wod_result, entries:workout_log_entries(movement_id, position, sets, reps, weight_kg, duration_sec, distance_m, calories)")
    .order("log_date", { ascending: false })
    .limit(limit);
  if (error) throw toDomainError(error);
  return data.map((r) => ({
    id: r.id, date: r.log_date, rpe: r.rpe as Rpe, memo: r.memo, wodDone: r.wod_done, wodResult: r.wod_result,
    entries: [...r.entries].sort((a, b) => a.position - b.position).map((e) => ({
      movementId: e.movement_id, sets: e.sets, reps: e.reps, weightKg: e.weight_kg,
      durationSec: e.duration_sec, distanceM: e.distance_m, calories: e.calories,
    })),
  }));
}

export async function requestCoachPlan(): Promise<number> {
  const { data, error } = await db().rpc("request_coach_plan");
  if (error) throw toDomainError(error);
  return data;
}

// 오늘 만든 요청 + 오늘 이후 계획의 요청(자정 직전 기록이 만든 요청이 자정 뒤에도 보이게)
export async function currentRequests(today: string): Promise<CoachRequest[]> {
  const { data, error } = await db().from("coach_requests").select("id, request_date, plan_date, status, error_code, created_at")
    .or(`request_date.eq.${today},plan_date.gte.${today}`).order("id");
  if (error) throw toDomainError(error);
  return data.map((r) => ({
    id: r.id, requestDate: r.request_date, planDate: r.plan_date, status: r.status as CoachRequest["status"], errorCode: r.error_code, createdAt: r.created_at,
  }));
}

// DB의 snake_case jsonb(supabase/functions/coach/plan.ts) → camelCase
const toPlan = (j: unknown, planDate: string): CoachPlan => {
  const p = j as { headline: string; wod_scaling: string | null; accessories: CoachPlan["accessories"]; mobility: CoachPlan["mobility"]; feedback: string };
  return { planDate, headline: p.headline, wodScaling: p.wod_scaling, accessories: p.accessories, mobility: p.mobility, feedback: p.feedback };
};

export async function latestPlan(planDate: string): Promise<CoachPlan | null> {
  const { data, error } = await db().from("coach_plans").select("plan, plan_date").eq("plan_date", planDate).order("id", { ascending: false }).limit(1).maybeSingle();
  if (error) throw toDomainError(error);
  return data ? toPlan(data.plan, data.plan_date) : null;
}

export async function getPlan(id: number): Promise<CoachPlan> {
  const { data, error } = await db().from("coach_plans").select("plan, plan_date").eq("id", id).single();
  if (error) throw toDomainError(error);
  return toPlan(data.plan, data.plan_date);
}

// ---- 관리자 ----
export async function adminUpsertWods(weekStart: string, items: Wod[]): Promise<void> {
  const { error } = await db().rpc("admin_upsert_wods", { p_week_start: weekStart, p_items: items });
  if (error) throw toDomainError(error);
}

export async function adminSetBoxRoom(roomId: number | null): Promise<void> {
  const { error } = await db().rpc("admin_set_box_room", { p_room_id: roomId });
  if (error) throw toDomainError(error);
}

export async function adminPostWeek(weekStart: string): Promise<void> {
  const { error } = await db().rpc("admin_post_week_to_box_room", { p_week_start: weekStart });
  if (error) throw toDomainError(error);
}

export async function adminGetCoachSettings(): Promise<{ boxRoomId: number | null }> {
  const { data, error } = await db().rpc("admin_get_coach_settings");
  if (error) throw toDomainError(error);
  return data as unknown as { boxRoomId: number | null };
}
