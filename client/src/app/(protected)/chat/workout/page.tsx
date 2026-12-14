"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Plus, RotateCw, UserCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScreenHeader } from "@/components/chat/ScreenHeader";
import { CoachProfileSheet } from "@/components/workout/CoachProfileSheet";
import { PlanView } from "@/components/workout/PlanView";
import { WorkoutHistory } from "@/components/workout/WorkoutHistory";
import { WorkoutLogSheet } from "@/components/workout/WorkoutLogSheet";
import { useCoach, useMovements } from "@/hooks/useCoach";
import useToast from "@/hooks/useToast";
import { shortDate } from "@/lib/coach-view";
import { getErrorMessage } from "@/lib/error-handler";
import type { CoachPlan, CoachRequestStatus, DomainError, Movement } from "@/types/domain";

// ?log=1(코치 방 계획 카드의 버튼)을 읽으므로 Suspense로 감싼다.
export default function WorkoutPage() {
  return (
    <Suspense>
      <Workout />
    </Suspense>
  );
}

function Workout() {
  const coach = useCoach();
  const { data: movements = [], isSuccess: movementsReady, isError: movementsError } = useMovements();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const logParam = useSearchParams().get("log") === "1";
  const [logOpen, setLogOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);

  const needsProfile = !coach.profileLoading && coach.profile === null;
  // 기록 시트는 오늘 기록·직전 값을 처음에 한 번 읽는다 → 실제로 받아 온 뒤에만 연다(실패한 빈 목록으로 저장하면 오늘 기록을 덮어쓴다)
  const ready = !!coach.profile && movementsReady && coach.logsReady;
  const loadFailed = coach.profileError || movementsError || coach.logsError || coach.planError;
  const closeLog = () => {
    setLogOpen(false);
    if (logParam) router.replace(pathname);
  };

  const requestPlan = async () => {
    try {
      await coach.requestPlan();
    } catch (e) {
      toast.error(getErrorMessage(e as DomainError)); // COACH_DAILY_LIMIT·COACH_BUSY는 힌트 문구 그대로
    }
  };

  // 가장 최근 요청이 이 날짜의 계획이면 그 상태를 보여 준다(끝난 요청은 계획이 대신 보인다).
  const statusFor = (date: string): CoachRequestStatus | null =>
    coach.latestRequest?.planDate === date && coach.latestRequest.status !== "done" ? coach.latestRequest.status : null;
  const todayStatus = statusFor(coach.today);
  const tomorrowStatus = statusFor(coach.tomorrow);
  const wod = coach.wodToday;

  return (
    <>
      <ScreenHeader
        title="운동"
        actions={
          <button
            type="button"
            onClick={() => setEditingProfile(true)}
            aria-label="코칭 프로필"
            disabled={!coach.profile}
            className="flex size-10 items-center justify-center rounded-full pressable hover:bg-muted active:bg-muted disabled:opacity-40"
          >
            <UserCog className="size-6" />
          </button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        {(loadFailed || coach.wodError) && (
          <button
            type="button"
            onClick={() => void coach.reload()}
            className="pressable mx-4 mt-3 flex min-h-11 w-[calc(100%-2rem)] items-center gap-2 rounded-xl bg-destructive/10 px-3 text-left text-sm text-destructive"
          >
            <RotateCw className="size-4 shrink-0" />
            운동 정보를 불러오지 못했어요 · 다시 시도
          </button>
        )}
        <section className="mx-4 mt-3 rounded-2xl bg-muted p-4" aria-label="오늘 와드">
          <p className="text-xs text-muted-foreground">오늘 {shortDate(coach.today)} 와드</p>
          {coach.wodError ? (
            <p className="mt-1 text-sm text-muted-foreground">와드를 불러오지 못했어요</p>
          ) : coach.wodLoading ? (
            <div className="mt-2 h-6 w-1/2 animate-pulse rounded bg-background" />
          ) : wod && !wod.isRest ? (
            <>
              <h2 className="mt-1 text-xl font-bold">{wod.title}</h2>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{wod.content}</p>
            </>
          ) : (
            <p className="mt-1 text-base font-semibold">{wod?.isRest ? "오늘은 쉬는 날이에요" : "와드가 아직 안 올라왔어요"}</p>
          )}
        </section>

        <PlanSection title="오늘 계획" plan={coach.planToday} movements={movements} status={todayStatus} onRetry={requestPlan} retrying={coach.requestingPlan}>
          {/* 계획이 있어도 다시 받을 수 있다(와드가 늦게 올라왔거나 프로필을 바꿨을 때). 한도·진행 중은 DB가 막는다 */}
          {!todayStatus && (
            <Button
              variant={coach.planToday ? "ghost" : "outline"}
              className={coach.planToday ? "h-11 w-full text-muted-foreground" : "h-11 w-full bg-background"}
              onClick={requestPlan}
              loading={coach.requestingPlan}
              disabled={!ready || coach.planError}
            >
              {coach.planToday ? "다시 받기" : "오늘 계획 받기"}
            </Button>
          )}
        </PlanSection>
        {(coach.planTomorrow || tomorrowStatus) && (
          // 내일 계획은 기록 저장이 만든다 → 실패하면 기록 시트를 연다(requestCoachPlan은 오늘 계획을 만든다)
          <PlanSection
            title="내일 계획"
            plan={coach.planTomorrow}
            movements={movements}
            status={tomorrowStatus}
            onRetry={() => setLogOpen(true)}
            retrying={false}
            failedLabel="계획을 못 만들었어요 · 기록을 다시 저장하면 다시 만들어요"
          />
        )}

        <div className="px-4 pt-4">
          <Button className="h-12 w-full text-base" onClick={() => setLogOpen(true)} disabled={!ready}>
            <Plus className="size-5" />
            오늘 운동 기록하기
          </Button>
        </div>
        {coach.logsReady && (
          <div className="mt-3">
            <WorkoutHistory logs={coach.logs} movements={movements} />
          </div>
        )}
      </div>

      <WorkoutLogSheet
        open={ready && (logOpen || logParam)}
        onClose={closeLog}
        date={coach.today}
        movements={movements}
        logs={coach.logs}
        onSave={coach.saveLog}
        saving={coach.savingLog}
      />
      <CoachProfileSheet
        open={needsProfile || editingProfile}
        onClose={needsProfile ? undefined : () => setEditingProfile(false)}
        profile={coach.profile ?? null}
        onSave={coach.saveProfile}
        saving={coach.savingProfile}
      />
    </>
  );
}

type SectionProps = {
  title: string;
  plan: CoachPlan | null;
  movements: Movement[];
  status: CoachRequestStatus | null;
  onRetry: () => void;
  retrying: boolean;
  failedLabel?: string;
  children?: React.ReactNode;
};

function PlanSection({ title, plan, movements, status, onRetry, retrying, failedLabel = "계획을 못 만들었어요 · 다시 시도", children }: SectionProps) {
  return (
    <section className="mx-4 mt-3 flex flex-col gap-3 rounded-2xl bg-muted p-4" aria-label={title}>
      <h2 className="text-xs text-muted-foreground">{title}</h2>
      {status === "pending" && (
        <p className="flex min-h-11 items-center gap-2 text-sm" role="status">
          <Loader2 className="size-4 animate-spin text-primary" />
          코치가 계획을 만드는 중…
        </p>
      )}
      {status === "failed" && (
        <button type="button" onClick={onRetry} disabled={retrying} className="pressable flex min-h-11 items-center gap-2 text-left text-sm text-destructive">
          {retrying ? <Loader2 className="size-4 animate-spin" /> : <RotateCw className="size-4" />}
          {failedLabel}
        </button>
      )}
      {plan && <PlanView plan={plan} movements={movements} />}
      {children}
    </section>
  );
}
