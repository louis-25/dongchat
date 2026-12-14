import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPlan, secondAttempt } from "./plan.ts";

const slugs = new Set(["bird-dog", "cat-cow", "plank"]);
const acc = (movement = "bird-dog", extra = {}) => ({ movement, sets: 3, reps: "10/10", load: null, tip: "허리 중립", ...extra });
const base = (over: Record<string, unknown> = {}) => ({
  headline: "허리 쪽은 쉬어갈게요",
  wod_scaling: "스러스터 20kg",
  accessories: [acc()],
  mobility: { movement: "cat-cow", duration: "2분" },
  feedback: "백스쿼트 5kg 올랐어요",
  ...over,
});

test("정상 출력은 그대로 통과", () => {
  assert.deepEqual(cleanPlan(base(), slugs), base());
});

test("없는 slug 보강은 버리고, 모두 버려지면 null", () => {
  const p = cleanPlan(base({ accessories: [acc("nope"), acc("plank")] }), slugs);
  assert.deepEqual(p?.accessories.map((a) => a.movement), ["plank"]);
  assert.equal(cleanPlan(base({ accessories: [acc("nope")] }), slugs), null);
});

test("빈 문자열 wod_scaling·reps·load는 null로 받는다(스키마는 \"\"를 허용)", () => {
  const p = cleanPlan(base({ wod_scaling: "", accessories: [acc("bird-dog", { reps: "", load: "" })] }), slugs);
  assert.equal(p?.wod_scaling, null);
  assert.deepEqual([p?.accessories[0].reps, p?.accessories[0].load], [null, null]);
});

test("headline 길이: 0자, 121자는 거절, 120자는 통과", () => {
  assert.equal(cleanPlan(base({ headline: "" }), slugs), null);
  assert.equal(cleanPlan(base({ headline: "가".repeat(121) }), slugs), null);
  assert.ok(cleanPlan(base({ headline: "가".repeat(120) }), slugs));
  assert.equal(cleanPlan(base({ headline: 5 }), slugs), null);
});

test("보강 5개, sets 11, 긴 tip은 거절", () => {
  assert.equal(cleanPlan(base({ accessories: Array.from({ length: 5 }, () => acc()) }), slugs), null);
  assert.equal(cleanPlan(base({ accessories: [acc("bird-dog", { sets: 11 })] }), slugs), null);
  assert.equal(cleanPlan(base({ accessories: [acc("bird-dog", { sets: 0 })] }), slugs), null);
  assert.equal(cleanPlan(base({ accessories: [acc("bird-dog", { tip: "a".repeat(81) })] }), slugs), null);
  assert.equal(cleanPlan(base({ accessories: [acc("bird-dog", { reps: "a".repeat(31) })] }), slugs), null);
});

test("mobility: 없는 slug는 null, 긴 duration은 거절, null은 통과", () => {
  assert.equal(cleanPlan(base({ mobility: { movement: "nope", duration: "2분" } }), slugs)?.mobility, null);
  assert.equal(cleanPlan(base({ mobility: { movement: "cat-cow", duration: "a".repeat(21) } }), slugs), null);
  assert.equal(cleanPlan(base({ mobility: null }), slugs)?.mobility, null);
});

test("wod_scaling·feedback 상한과 객체가 아닌 입력", () => {
  assert.equal(cleanPlan(base({ wod_scaling: "a".repeat(301) }), slugs), null);
  assert.equal(cleanPlan(base({ wod_scaling: null }), slugs)?.wod_scaling, null);
  assert.equal(cleanPlan(base({ feedback: "a".repeat(201) }), slugs), null);
  assert.equal(cleanPlan(base({ feedback: "" }), slugs)?.feedback, "");
  assert.equal(cleanPlan(null, slugs), null);
  assert.equal(cleanPlan("x", slugs), null);
});

test("길이는 코드 포인트 기준", () => {
  assert.ok(cleanPlan(base({ headline: "😀".repeat(120) }), slugs));
  assert.equal(cleanPlan(base({ headline: "😀".repeat(121) }), slugs), null);
});

test("secondAttempt: 90초 전이면 남은 시간(최대 60초)·재시도 없이, 90초부터는 하지 않음", () => {
  assert.deepEqual(secondAttempt(0), { timeout: 60_000, maxRetries: 0 });
  assert.deepEqual(secondAttempt(85_000), { timeout: 55_000, maxRetries: 0 });
  assert.equal(secondAttempt(90_000), null);
});
