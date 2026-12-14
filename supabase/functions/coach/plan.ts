// 모델 출력 검증(스펙 §6.3). 순수 TS — 클라이언트 npm test(node)가 함께 돌린다.
// 길이는 코드 포인트 기준(DB char_length와 같게). 상한을 넘으면 자르지 않고 거절(null).
export type CoachPlan = {
  headline: string;
  wod_scaling: string | null;
  accessories: { movement: string; sets: number; reps: string | null; load: string | null; tip: string }[];
  mobility: { movement: string; duration: string } | null;
  feedback: string;
};

const len = (s: string) => [...s].length;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, min: number, max: number): v is string => typeof v === "string" && len(v) >= min && len(v) <= max;
const strOrNull = (v: unknown, max: number): v is string | null => v === null || str(v, 1, max);
// 구조화 출력 스키마는 ""를 허용한다 → 선택 칸의 빈 문자열은 "없음"(null)으로 받는다.
const blank = (v: unknown) => (v === "" ? null : v);

export function cleanPlan(raw: unknown, slugs: Set<string>): CoachPlan | null {
  if (!isObj(raw)) return null;
  const { headline, accessories, mobility, feedback } = raw;
  const wod_scaling = blank(raw.wod_scaling);
  if (!str(headline, 1, 120) || !strOrNull(wod_scaling, 300) || !str(feedback, 0, 200)) return null;
  if (!Array.isArray(accessories) || accessories.length > 4) return null;

  const kept: CoachPlan["accessories"] = [];
  for (const a of accessories) {
    if (!isObj(a)) return null;
    const { movement, sets, tip } = a;
    const reps = blank(a.reps), load = blank(a.load);
    if (typeof sets !== "number" || !Number.isInteger(sets) || sets < 1 || sets > 10) return null;
    if (!strOrNull(reps, 30) || !strOrNull(load, 30) || !str(tip, 0, 80)) return null;
    if (typeof movement !== "string" || !slugs.has(movement)) continue; // 없는 slug 항목은 버린다
    kept.push({ movement, sets, reps, load, tip });
  }
  if (kept.length === 0) return null;

  let mob: CoachPlan["mobility"] = null;
  if (mobility !== null && mobility !== undefined) {
    if (!isObj(mobility) || !str(mobility.duration, 1, 20)) return null;
    if (typeof mobility.movement === "string" && slugs.has(mobility.movement)) {
      mob = { movement: mobility.movement, duration: mobility.duration };
    }
  }
  return { headline, wod_scaling, accessories: kept, mobility: mob, feedback };
}

// 두 번째 생성(형식 오류 재생성)의 요청 옵션. 요청 시작부터 잰 elapsedMs로 정한다.
// 상한: 첫 시도 60초 × (1 + 재시도 1) ≈ 121초 → 90초가 지났으면 안 하고, 하면 재시도 없이 남은 시간만 써서
// 전체 140초 이하(Supabase Free 벽시계 약 150초·클라 3분 규칙 안. 워커가 죽으면 coach_fail을 못 부른다).
export function secondAttempt(elapsedMs: number): { timeout: number; maxRetries: 0 } | null {
  if (elapsedMs >= 90_000) return null;
  return { timeout: Math.min(60_000, 140_000 - elapsedMs), maxRetries: 0 };
}
