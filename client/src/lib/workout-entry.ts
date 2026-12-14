import type { Measure, WorkoutEntryInput } from "../types/domain.ts";

export type Field = "sets" | "reps" | "weightKg" | "durationSec" | "distanceM" | "calories";

// 스펙 §4.4 표. DB(save_workout_log)가 같은 규칙으로 다시 검사한다.
const FIELDS: Record<Measure, { required: Field[]; optional: Field[] }> = {
  weight_reps: { required: ["reps", "weightKg"], optional: ["sets"] },
  reps: { required: ["reps"], optional: ["sets"] },
  time: { required: ["durationSec"], optional: ["sets"] },
  distance: { required: ["distanceM"], optional: ["durationSec"] },
  calories: { required: ["calories"], optional: ["durationSec"] },
};

export const entryFields = (measure: Measure) => FIELDS[measure];

const LABEL: Record<Field, string> = {
  sets: "세트", reps: "횟수", weightKg: "무게", durationSec: "시간", distanceM: "거리", calories: "칼로리",
};

export function validateEntry(measure: Measure, input: Partial<Record<Field, number | null>>): string | null {
  const { required, optional } = FIELDS[measure];
  for (const f of [...required, ...optional]) {
    const v = input[f];
    if (v == null) {
      if (required.includes(f)) return `${LABEL[f]}을(를) 입력해 주세요.`;
      continue;
    }
    // 무게는 0 이상(맨몸), 나머지는 양수
    if (!Number.isFinite(v) || (f === "weightKg" ? v < 0 : v <= 0)) return `${LABEL[f]}은(는) ${f === "weightKg" ? "0 이상" : "0보다 큰"} 숫자여야 해요.`;
    if (f !== "weightKg" && !Number.isInteger(v)) return `${LABEL[f]}은(는) 정수여야 해요.`;
  }
  return null;
}

// 동작 방식에 없는 칸은 null로 비운다(DB도 null로 강제).
export function cleanEntry(measure: Measure, movementId: number, input: Partial<Record<Field, number | null>>): WorkoutEntryInput {
  const { required, optional } = FIELDS[measure];
  const keep = (f: Field) => (required.includes(f) || optional.includes(f) ? (input[f] ?? null) : null);
  return {
    movementId, sets: keep("sets"), reps: keep("reps"), weightKg: keep("weightKg"),
    durationSec: keep("durationSec"), distanceM: keep("distanceM"), calories: keep("calories"),
  };
}

// 한국 날짜 'YYYY-MM-DD'(서버 private.kst_today()와 같은 기준)
export const kstToday = (now: Date = new Date()): string => now.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

export const youtubeSearchUrl = (nameEn: string): string =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(nameEn)}+crossfit`;
