"use client";

import { useDeferredValue, useState } from "react";
import { Check, Info, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { MovementArt } from "@/components/workout/MovementArt";
import { CATEGORY_LABEL } from "@/lib/coach-view";
import { searchMovements } from "@/lib/movement-search";
import { cn } from "@/lib/utils";
import type { Movement, MovementCategory } from "@/types/domain";

type Props = {
  /** 이미 최근 쓴 순으로 정렬된 목록 */
  movements: Movement[];
  selected: ReadonlySet<number>;
  onToggle: (m: Movement) => void;
  onInfo: (m: Movement) => void;
};

const CATEGORIES = Object.keys(CATEGORY_LABEL) as MovementCategory[];

// 검색창 + 카테고리 칩 + 카드 그리드. 카드를 누르면 고르기/빼기, (i)는 상세.
export function MovementPicker({ movements, selected, onToggle, onInfo }: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<MovementCategory | undefined>();
  const shown = searchMovements(movements, useDeferredValue(query), category);
  // 보이는 칩은 36px, 누르는 영역은 위아래 여백까지 44px
  const chip = (active: boolean) =>
    cn(
      "pressable flex h-11 shrink-0 items-center text-sm",
      "[&>span]:flex [&>span]:h-9 [&>span]:items-center [&>span]:rounded-full [&>span]:px-3.5",
      active ? "[&>span]:bg-primary [&>span]:text-primary-foreground" : "[&>span]:bg-muted [&>span]:text-muted-foreground",
    );

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="동작 검색 (예: 백스쿼트, BS, pull up)"
          aria-label="동작 검색"
          className="h-11 pl-9"
        />
      </div>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label="카테고리">
        <button type="button" className={chip(!category)} aria-pressed={!category} onClick={() => setCategory(undefined)}>
          <span>전체</span>
        </button>
        {CATEGORIES.map((c) => (
          <button key={c} type="button" className={chip(category === c)} aria-pressed={category === c} onClick={() => setCategory(category === c ? undefined : c)}>
            <span>{CATEGORY_LABEL[c]}</span>
          </button>
        ))}
      </div>
      <ul className="grid max-h-[34dvh] grid-cols-3 gap-2 overflow-y-auto rounded-xl" aria-label="동작 목록">
        {shown.map((m) => {
          const on = selected.has(m.id);
          return (
            <li key={m.id} className="relative">
              <button
                type="button"
                onClick={() => onToggle(m)}
                aria-pressed={on}
                className={cn(
                  "pressable flex h-full min-h-24 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 pb-2 pt-3 text-center",
                  on ? "border-primary bg-primary/10" : "border-transparent bg-muted",
                )}
              >
                <MovementArt slug={m.slug} category={m.category} size={40} animate={false} />
                <span className="line-clamp-2 text-xs font-medium leading-tight">{m.nameKo}</span>
              </button>
              {on && (
                <Check className="pointer-events-none absolute left-1.5 top-1.5 size-4 rounded-full bg-primary p-0.5 text-primary-foreground" aria-hidden />
              )}
              <button
                type="button"
                onClick={() => onInfo(m)}
                aria-label={`${m.nameKo} 자세히`}
                className="pressable absolute right-0 top-0 flex size-11 items-start justify-end p-1.5 text-muted-foreground"
              >
                <Info className="size-4" />
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="col-span-3 py-6 text-center text-sm text-muted-foreground">찾는 동작이 없어요</li>}
      </ul>
    </div>
  );
}
