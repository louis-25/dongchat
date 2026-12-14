"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { PlanView } from "@/components/workout/PlanView";
import { useMovements } from "@/hooks/useCoach";
import { getPlan } from "@/services/coach";

type Props = { planId: number; fallback: string };

// 코치 방의 계획 메시지. 계획은 바뀌지 않으므로 한 번만 받는다("coach" 접두어 밖 — 실시간 무효화 대상 아님).
export function CoachPlanCard({ planId, fallback }: Props) {
  const plan = useQuery({ queryKey: ["coach-plan", planId], queryFn: () => getPlan(planId), staleTime: Infinity });
  const movements = useMovements();
  const box = "w-72 max-w-[78vw] rounded-[14px] bg-muted p-4 text-foreground";

  if (plan.isError || movements.isError) {
    return (
      <div className={`${box} text-sm`}>
        <p className="text-muted-foreground">계획을 불러오지 못했어요. 운동 탭에서 확인해 주세요.</p>
        {fallback && <p className="mt-2 whitespace-pre-wrap break-words">{fallback}</p>}
      </div>
    );
  }
  if (!plan.data || !movements.data) {
    return (
      <div className={`${box} flex flex-col gap-2`} aria-busy="true" aria-label="계획 불러오는 중">
        <div className="h-4 w-3/4 animate-pulse rounded bg-background" />
        <div className="h-11 animate-pulse rounded-lg bg-background" />
        <div className="h-11 animate-pulse rounded-lg bg-background" />
      </div>
    );
  }
  return (
    <div className={box}>
      <PlanView plan={plan.data} movements={movements.data} />
      <Link href="/chat/workout?log=1" className="pressable mt-3 flex h-11 items-center justify-center gap-1 rounded-xl bg-primary text-sm font-semibold text-primary-foreground">
        오늘 운동 기록하기
        <ChevronRight className="size-4" />
      </Link>
    </div>
  );
}
