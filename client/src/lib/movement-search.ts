import type { Movement, MovementCategory } from "../types/domain.ts";

// 공백·하이픈 무시("pull up" = "Pull-up")
const norm = (s: string) => s.toLowerCase().replace(/[\s-]+/g, "");

// 이름·영문·별칭 부분 일치(대소문자·공백·하이픈 무시). 빈 검색어 = 전체(카테고리 필터만 적용).
export function searchMovements(list: Movement[], query: string, category?: MovementCategory): Movement[] {
  const q = norm(query);
  return list.filter(
    (m) =>
      (!category || m.category === category) &&
      (q === "" || [m.nameKo, m.nameEn, ...m.aliases].some((n) => norm(n).includes(q))),
  );
}
