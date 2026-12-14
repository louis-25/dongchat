import { test } from "node:test";
import assert from "node:assert/strict";
import { searchMovements } from "./movement-search.ts";
import type { Movement } from "../types/domain.ts";

const mv = (slug: string, nameKo: string, nameEn: string, aliases: string[], category: Movement["category"]): Movement => ({
  id: 1, slug, nameKo, nameEn, aliases, category, measure: "weight_reps", cue: "c", videoUrl: null,
});
const list = [
  mv("back-squat", "백 스쿼트", "Back Squat", ["BS", "백스쿼트"], "weightlifting"),
  mv("pull-up", "풀업", "Pull-up", ["턱걸이"], "gymnastics"),
];
const slugs = (r: Movement[]) => r.map((m) => m.slug);

test("한글·영문·별칭, 대소문자·공백 무시", () => {
  for (const q of ["백 스쿼트", "backsquat", "BS", "bs", " 백스쿼트 "]) assert.deepEqual(slugs(searchMovements(list, q)), ["back-squat"], q);
  for (const q of ["턱걸이", "pull up", "pullup", "Pull-up"]) assert.deepEqual(slugs(searchMovements(list, q)), ["pull-up"], q);
});
test("카테고리 필터", () => {
  assert.deepEqual(slugs(searchMovements(list, "", "gymnastics")), ["pull-up"]);
  assert.deepEqual(searchMovements(list, "squat", "gymnastics"), []);
});
test("빈 검색어 = 전체", () => {
  assert.equal(searchMovements(list, "  ").length, 2);
});
