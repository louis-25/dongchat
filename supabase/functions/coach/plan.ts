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

export function cleanPlan(raw: unknown, slugs: Set<string>): CoachPlan | null {
  if (!isObj(raw)) return null;
  const { headline, wod_scaling, accessories, mobility, feedback } = raw;
  if (!str(headline, 1, 120) || !strOrNull(wod_scaling, 300) || !str(feedback, 0, 200)) return null;
  if (!Array.isArray(accessories) || accessories.length > 4) return null;

  const kept: CoachPlan["accessories"] = [];
  for (const a of accessories) {
    if (!isObj(a)) return null;
    const { movement, sets, reps, load, tip } = a;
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
