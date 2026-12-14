import { MovementArt } from "@/components/workout/MovementArt";
import { shortDate } from "@/lib/coach-view";
import type { CoachPlan, Movement } from "@/types/domain";

type Props = { plan: CoachPlan; movements: Movement[] };

// 코치 계획 한 장. 운동 탭과 코치 방 계획 카드가 함께 쓴다(페이지 상태 없음).
export function PlanView({ plan, movements }: Props) {
  const bySlug = new Map(movements.map((m) => [m.slug, m]));
  const name = (slug: string) => bySlug.get(slug)?.nameKo ?? slug;
  const category = (slug: string) => bySlug.get(slug)?.category ?? "accessory";

  return (
    <div className="flex flex-col gap-3">
      <p className="-mb-2 text-xs font-medium tabular-nums text-primary">{shortDate(plan.planDate)} 계획</p>
      <p className="text-[15px] font-semibold leading-snug">{plan.headline}</p>
      {plan.wodScaling && (
        <p className="rounded-xl bg-background px-3 py-2 text-sm leading-relaxed">
          <span className="mr-1.5 font-medium text-primary">와드 조절</span>
          {plan.wodScaling}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {plan.accessories.map((a, i) => (
          <li key={i} className="flex items-center gap-3">
            <MovementArt slug={a.movement} category={category(a.movement)} size={44} animate={false} className="rounded-lg bg-background" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-medium">{name(a.movement)}</span>
                <span className="tabular-nums text-muted-foreground">
                  {a.sets}세트{a.reps && ` × ${a.reps}`}
                  {a.load && ` · ${a.load}`}
                </span>
              </p>
              {a.tip && <p className="text-xs text-muted-foreground">{a.tip}</p>}
            </div>
          </li>
        ))}
        {plan.mobility && (
          <li className="flex items-center gap-3">
            <MovementArt slug={plan.mobility.movement} category={category(plan.mobility.movement)} size={44} animate={false} className="rounded-lg bg-background" />
            <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-medium">{name(plan.mobility.movement)}</span>
              <span className="text-muted-foreground">회복 · {plan.mobility.duration}</span>
            </p>
          </li>
        )}
      </ul>
      {plan.feedback && <p className="border-l-2 border-primary pl-3 text-sm text-muted-foreground">{plan.feedback}</p>}
    </div>
  );
}
