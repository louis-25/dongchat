import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanEntry, entryFields, kstToday, validateEntry, youtubeSearchUrl } from "./workout-entry.ts";

test("measure별 칸(스펙 §4.4)", () => {
  assert.deepEqual(entryFields("weight_reps"), { required: ["reps", "weightKg"], optional: ["sets"] });
  assert.deepEqual(entryFields("reps"), { required: ["reps"], optional: ["sets"] });
  assert.deepEqual(entryFields("time"), { required: ["durationSec"], optional: ["sets"] });
  assert.deepEqual(entryFields("distance"), { required: ["distanceM"], optional: ["durationSec"] });
  assert.deepEqual(entryFields("calories"), { required: ["calories"], optional: ["durationSec"] });
});
test("validateEntry: 필수 누락·0·음수 거절, 맨몸 무게 0 허용", () => {
  assert.equal(validateEntry("weight_reps", { reps: 5, weightKg: 60 }), null);
  assert.equal(validateEntry("weight_reps", { reps: 5, weightKg: 0 }), null);
  assert.notEqual(validateEntry("weight_reps", { reps: 5 }), null);
  assert.notEqual(validateEntry("reps", { reps: 0 }), null);
  assert.notEqual(validateEntry("reps", { reps: -3 }), null);
  assert.notEqual(validateEntry("reps", { reps: 5, sets: 0 }), null);
  assert.notEqual(validateEntry("reps", { reps: 2.5 }), null);
  assert.equal(validateEntry("distance", { distanceM: 400, durationSec: null }), null);
});
test("cleanEntry: 해당 없는 칸은 null", () => {
  assert.deepEqual(cleanEntry("reps", 3, { reps: 10, weightKg: 20, sets: 3 }), {
    movementId: 3, sets: 3, reps: 10, weightKg: null, durationSec: null, distanceM: null, calories: null,
  });
});
test("kstToday: UTC 16시 = 다음 날 KST", () => {
  assert.equal(kstToday(new Date("2026-12-14T16:00:00Z")), "2026-12-15");
  assert.equal(kstToday(new Date("2026-12-14T14:59:00Z")), "2026-12-14");
});
test("youtubeSearchUrl", () => {
  assert.equal(youtubeSearchUrl("Back Squat"), "https://www.youtube.com/results?search_query=Back%20Squat+crossfit");
});
