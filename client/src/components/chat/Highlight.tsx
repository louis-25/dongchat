import { highlightParts } from "@/lib/search";

// 검색어 부분을 노란 형광펜으로(말풍선 색·다크 모드와 상관없이 잘 보이게 글자색 고정)
export function Highlight({ text, query }: { text: string; query?: string }) {
  if (!query) return text;
  return highlightParts(text, query).map((p, i) =>
    p.hit ? (
      <mark key={i} className="rounded-[3px] bg-highlight text-highlight-foreground">
        {p.text}
      </mark>
    ) : (
      p.text
    ),
  );
}
