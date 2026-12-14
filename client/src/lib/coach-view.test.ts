import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, mondayOf, lastEntry, recentFirst, requestStatus, shortDate } from "./coach-view.ts";
import type { CoachRequest, Movement, WorkoutLog } from "../types/domain.ts";

test("addDays·shortDate: 월·연 경계", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(shortDate("2026-12-15"), "12/15 (화)");
});

test("requestStatus: 3분 넘은 pending은 실패", () => {
  const r: CoachRequest = { id: 1, requestDate: "2026-12-14", planDate: "2026-12-15", status: "pending", errorCode: null, createdAt: "2026-12-14T00:00:00Z" };
  const t0 = Date.parse(r.createdAt);
  assert.equal(requestStatus(r, t0 + 60_000), "pending");
  assert.equal(requestStatus(r, t0 + 181_000), "failed");
  assert.equal(requestStatus({ ...r, status: "done" }, t0 + 999_999), "done");
});

const mv = (id: number) => ({ id }) as Movement;
const entry = (movementId: number, reps: number) => ({ movementId, sets: null, reps, weightKg: null, durationSec: null, distanceM: null, calories: null });
const logs = [
  { entries: [entry(3, 10)] },
  { entries: [entry(1, 5), entry(3, 7)] },
] as WorkoutLog[];

test("recentFirst: 최근 쓴 동작 먼저, 나머지는 원래 순서", () => {
  assert.deepEqual(recentFirst([mv(1), mv(2), mv(3), mv(4)], logs).map((m) => m.id), [3, 1, 2, 4]);
});

test("lastEntry: 가장 최근 값", () => {
  assert.equal(lastEntry(logs, 3)?.reps, 10);
  assert.equal(lastEntry(logs, 1)?.reps, 5);
  assert.equal(lastEntry(logs, 2), null);
});

test("mondayOf: 월~일은 같은 월요일, 주 이동은 월·연 경계를 넘는다", () => {
  assert.equal(mondayOf("2026-12-14"), "2026-12-14");
  assert.equal(mondayOf("2026-12-20"), "2026-12-14");
  assert.equal(mondayOf("2027-01-01"), "2026-12-28");
  assert.equal(addDays(mondayOf("2026-12-28"), 7), "2027-01-04");
  assert.equal(addDays("2026-03-02", -7), "2026-02-23");
});
