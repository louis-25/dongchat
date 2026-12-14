// AI 코치(스펙 2026-12-14-ai-coach-design.md §6). DB(private.enqueue_coach_request, pg_net)가 x-webhook-secret과 함께
// { requestId }를 보낸다. 바로 202를 돌려주고 생성은 백그라운드에서 이어간다. 로그에는 요청 id·오류 분류만 남긴다.
import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import Anthropic from "npm:@anthropic-ai/sdk@1.20.0";
import { betaZodOutputFormat } from "npm:@anthropic-ai/sdk@1.20.0/helpers/beta/zod";
import { z } from "npm:zod@4.6.7";
import { buildPrompt, type CoachContext, type LogRow, type Msg } from "./prompt.ts";
import { cleanPlan, secondAttempt, type CoachPlan } from "./plan.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const MODEL = "claude-opus-5-5";
const env = (name: string) => Deno.env.get(name) ?? "";
const SECRET = env("COACH_WEBHOOK_SECRET");
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
// 시간 제한 60초, 실패 시 1회 재시도(스펙 §6). 형식 오류 재생성의 시간 상한은 secondAttempt(plan.ts).
const anthropic = new Anthropic({ apiKey: env("ANTHROPIC_API_KEY"), timeout: 60_000, maxRetries: 1 });

// 구조화 출력 스키마. API가 받지 않는 길이 제약은 SDK가 description 힌트로 옮긴다 → 실제 검사는 cleanPlan.
const PlanSchema = z.object({
  headline: z.string().min(1).max(120),
  wod_scaling: z.string().max(300).nullable(),
  accessories: z.array(
    z.object({
      movement: z.string(),
      sets: z.number().int().min(1).max(10),
      reps: z.string().max(30).nullable(),
      load: z.string().max(30).nullable(),
      tip: z.string().max(80),
    }),
  ).min(1).max(4),
  mobility: z.object({ movement: z.string(), duration: z.string().min(1).max(20) }).nullable(),
  feedback: z.string().max(200),
});
const FORMAT = betaZodOutputFormat(PlanSchema);

const reply = (status: number) => Response.json({ status }, { status });

// 같은 길이의 비교만 상수 시간(길이는 비밀이 아님).
function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length || x.length === 0) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const kst = (ts: string) => new Date(ts).toLocaleString("sv-SE", { timeZone: "Asia/Seoul" }).slice(0, 16);
const compact = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));

function must<T>(r: { data: T | null; error: { message: string } | null }, what: string): T {
  if (r.error || r.data === null) throw new Error(`query ${what}`);
  return r.data;
}

type Req = { id: number; user_id: string; request_date: string; plan_date: string; status: string };

async function loadContext(req: Req): Promise<{ ctx: CoachContext; slugs: Set<string> } | null> {
  const uid = req.user_id, planDate = req.plan_date;
  const monday = addDays(planDate, -((new Date(`${planDate}T00:00:00Z`).getUTCDay() + 6) % 7));
  const since7 = new Date(Date.now() - 7 * 86_400_000).toISOString();

  const profileRes = await admin.from("coach_profiles")
    .select("level, goal, injuries, injury_note, one_rm, days_per_week, coach_room_id").eq("user_id", uid).maybeSingle();
  if (profileRes.error) throw new Error("query profile");
  if (!profileRes.data) return null; // 프로필이 사라짐(탈퇴 등)
  const { coach_room_id, ...profile } = profileRes.data; // §3.1 항목만(닉네임·이름 없음)

  const [logs, wods, msgs, plans, moves] = await Promise.all([
    admin.from("workout_logs")
      .select("log_date, rpe, memo, wod_done, wod_result, workout_log_entries(position, sets, reps, weight_kg, duration_sec, distance_m, calories, movements(slug, name_ko))")
      .eq("user_id", uid).gte("log_date", addDays(planDate, -14)).lt("log_date", planDate).order("log_date"),
    admin.from("wods").select("wod_date, is_rest, title, content")
      .gte("wod_date", monday).lte("wod_date", addDays(monday, 6)).order("wod_date"),
    coach_room_id === null
      ? Promise.resolve({ data: [], error: null })
      : admin.from("messages").select("content, created_at")
        .eq("room_id", coach_room_id).eq("sender_id", uid).eq("kind", "user").is("deleted_at", null)
        .is("sticker", null).is("image_path", null).is("image_paths", null).is("poll_id", null)
        .gte("created_at", since7).order("created_at"),
    admin.from("coach_plans").select("plan_date, plan").eq("user_id", uid).order("created_at", { ascending: false }).limit(3),
    admin.from("movements").select("slug, name_ko, category").order("slug"),
  ]);

  type Entry = { position: number; movements: { slug: string; name_ko: string } | null; [k: string]: unknown };
  const logRows: LogRow[] = must(logs, "logs").map(({ workout_log_entries, ...l }) => ({
    ...l,
    entries: ((workout_log_entries ?? []) as unknown as Entry[])
      .sort((a, b) => a.position - b.position)
      .map(({ position: _p, movements: m, ...e }) => compact({ movement: m?.slug ?? null, name: m?.name_ko ?? null, ...e })),
  }));
  const weekWods = must(wods, "wods");
  const day = weekWods.find((w) => w.wod_date === planDate);
  const planWod: CoachContext["planWod"] = !day
    ? { state: "none" }
    : day.is_rest
    ? { state: "rest" }
    : { state: "wod", title: day.title ?? undefined, content: day.content ?? undefined };
  const memberMessages: Msg[] = must(msgs, "messages").map((m) => ({ at: kst(m.created_at), text: m.content }));
  const movements = must(moves, "movements").map((m) => ({ slug: m.slug, name: m.name_ko, category: m.category }));

  return {
    ctx: {
      profile,
      logs: logRows,
      weekWods,
      today: req.request_date,
      planDate,
      planWod,
      memberMessages,
      recentPlans: must(plans, "plans"),
      movements,
    },
    slugs: new Set(movements.map((m) => m.slug)),
  };
}

type Outcome = { plan: CoachPlan; model: string } | { fail: "REFUSAL" | "INVALID_OUTPUT" };

async function generate(system: string, user: string, slugs: Set<string>, startedAt: number): Promise<Outcome> {
  for (let attempt = 0; attempt < 2; attempt++) { // 형식이 틀리면 1회 다시 생성(§6.3)
    const opts = attempt === 0 ? undefined : secondAttempt(Date.now() - startedAt);
    if (opts === null) break; // 시간 예산 초과 → INVALID_OUTPUT
    // parse()는 거절·형식 오류를 예외로 바꿔 분류를 잃으므로 create()로 받고 직접 검사한다.
    const msg = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content: user }],
      output_config: { effort: "medium", format: FORMAT },
      fallbacks: "default", // 서버 측 거절 대체
      betas: ["server-side-fallback-2026-07-01"],
    }, opts);
    if (msg.stop_reason === "refusal") return { fail: "REFUSAL" };
    const text = msg.content.find((b) => b.type === "text")?.text;
    let raw: unknown = null;
    try {
      raw = text ? JSON.parse(text) : null;
    } catch { /* 잘린 출력 등 → 다시 생성 */ }
    const plan = cleanPlan(raw, slugs);
    if (plan) return { plan, model: msg.model }; // 대체 모델이 답했으면 그 모델
  }
  return { fail: "INVALID_OUTPUT" };
}

async function fail(id: number, code: string) {
  const { error } = await admin.rpc("coach_fail", { p_request_id: id, p_error_code: code });
  if (error) console.error("coach_fail failed", id, error.code);
}

async function run(id: number) {
  const startedAt = Date.now();
  try {
    const r = await admin.from("coach_requests").select("id, user_id, request_date, plan_date, status").eq("id", id).maybeSingle();
    if (r.error) throw new Error("query request");
    if (!r.data || r.data.status !== "pending") return; // TIMEOUT 처리됨·중복 호출
    const loaded = await loadContext(r.data);
    if (!loaded) return await fail(id, "API_ERROR");

    const { system, user } = buildPrompt(loaded.ctx);
    const out = await generate(system, user, loaded.slugs, startedAt);
    if ("fail" in out) {
      console.warn("coach plan failed", id, out.fail);
      return await fail(id, out.fail);
    }
    const { error } = await admin.rpc("coach_deliver", { p_request_id: id, p_plan: out.plan, p_model: out.model });
    if (error) {
      console.error("coach_deliver failed", id, error.code);
      await fail(id, "API_ERROR");
    }
  } catch (e) {
    // 메시지에 요청 내용이 섞일 수 있어 분류(이름·상태 코드)만 남긴다
    console.error("coach error", id, e instanceof Error ? e.name : typeof e, (e as { status?: number })?.status ?? "");
    await fail(id, "API_ERROR");
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405);
  if (!SECRET || !sameSecret(req.headers.get("x-webhook-secret") ?? "", SECRET)) return reply(401);

  let id: unknown;
  try {
    id = (await req.json())?.requestId;
  } catch {
    return reply(400);
  }
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) return reply(400);

  // fail() 자체가 던져도 처리되지 않은 거부가 되지 않게(분류만 기록)
  EdgeRuntime.waitUntil(run(id).catch((e) => console.error("coach run failed", id, e instanceof Error ? e.name : typeof e)));
  return reply(202);
});
