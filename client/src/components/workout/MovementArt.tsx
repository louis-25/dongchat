import type { CSSProperties } from "react";
import { Activity, Dumbbell, PersonStanding, StretchHorizontal, Target, type LucideIcon } from "lucide-react";

import { MOVEMENT_ART } from "@/lib/movement-art";
import { cn } from "@/lib/utils";
import type { MovementCategory } from "@/types/domain";

const CATEGORY_ICON: Record<MovementCategory, LucideIcon> = {
  weightlifting: Dumbbell,
  gymnastics: PersonStanding,
  monostructural: Activity,
  accessory: Target,
  mobility: StretchHorizontal,
};

// SVG를 마스크로 써서 글자색(bg-current)으로 칠한다 — <img>로는 currentColor를 물려받지 못해 테마를 따라가지 않는다.
const frame = (slug: string, k: "a" | "b"): CSSProperties => {
  const mask = `url(/movements/${slug}-${k}.svg) center / contain no-repeat`;
  return { mask, WebkitMask: mask };
};

type Props = {
  slug: string;
  category: MovementCategory;
  /** 한 변 px. 기본 48 */
  size?: number;
  /** false면 시작 자세만 */
  animate?: boolean;
  /** 동작 이름. 없으면 장식으로 보고 스크린 리더에서 숨긴다 */
  label?: string;
  className?: string;
};

/** 동작 그림: 시작·끝 두 장을 0.6초씩 번갈아 보여 준다(동작 줄이기 설정이면 시작 자세 고정). 그림이 없으면 카테고리 아이콘. */
export function MovementArt({ slug, category, size = 48, animate = true, label, className }: Props) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  const box = cn("relative inline-flex shrink-0 items-center justify-center", className);

  if (!MOVEMENT_ART.has(slug)) {
    const Icon = CATEGORY_ICON[category];
    return (
      <span {...a11y} className={cn(box, "text-muted-foreground")} style={{ width: size, height: size }}>
        <Icon size={Math.round(size * 0.6)} strokeWidth={1.75} />
      </span>
    );
  }

  return (
    <span {...a11y} className={box} style={{ width: size, height: size }}>
      <span
        className={cn("absolute inset-0 bg-current", animate && "animate-movement-frame motion-reduce:animate-none")}
        style={frame(slug, "a")}
      />
      {animate && (
        <span
          className="absolute inset-0 bg-current animate-movement-frame [animation-delay:-0.6s] motion-reduce:hidden"
          style={frame(slug, "b")}
        />
      )}
    </span>
  );
}
