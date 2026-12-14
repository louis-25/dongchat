"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, requestStatus, STALE_PENDING_MS } from "@/lib/coach-view";
import { kstToday } from "@/lib/workout-entry";
import {
  getCoachProfile, latestPlan, listMovements, listWods, listWorkoutLogs, requestCoachPlan, saveWorkoutLog, currentRequests, upsertCoachProfile,
} from "@/services/coach";

// 모든 코치 쿼리는 ["coach", ...] 아래 — coach_request_updated 수신 시 ChatProvider가 통째로 무효화한다.
export const COACH_QUERY_KEY = ["coach"] as const;

export const useMovements = () =>
  useQuery({ queryKey: ["coach", "movements"], queryFn: listMovements, staleTime: Infinity });

export const useCoach = () => {
  const queryClient = useQueryClient();
  const today = kstToday();
  const tomorrow = addDays(today, 1);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: COACH_QUERY_KEY });

  const profile = useQuery({ queryKey: ["coach", "profile"], queryFn: getCoachProfile });
  const wods = useQuery({ queryKey: ["coach", "wods", today], queryFn: () => listWods(today, today) });
  const planToday = useQuery({ queryKey: ["coach", "plan", today], queryFn: () => latestPlan(today) });
  const planTomorrow = useQuery({ queryKey: ["coach", "plan", tomorrow], queryFn: () => latestPlan(tomorrow) });
  const requests = useQuery({ queryKey: ["coach", "requests", today], queryFn: () => currentRequests(today) });
  const logs = useQuery({ queryKey: ["coach", "logs"], queryFn: () => listWorkoutLogs(30) });

  const saveLog = useMutation({ mutationFn: saveWorkoutLog, onSettled: invalidate });
  const requestPlan = useMutation({ mutationFn: requestCoachPlan, onSettled: invalidate });
  const saveProfile = useMutation({ mutationFn: upsertCoachProfile, onSettled: invalidate });

  // 가장 최근 요청(id 순). pending이 3분을 넘기면 실패로 보이도록 그 시각에 한 번 다시 그린다.
  const latest = requests.data?.at(-1) ?? null;
  const [now, setNow] = useState(() => Date.now());
  const staleAt = latest?.status === "pending" ? new Date(latest.createdAt).getTime() + STALE_PENDING_MS : null;
  useEffect(() => {
    if (staleAt === null) return;
    const t = window.setTimeout(() => setNow(Date.now()), Math.max(0, staleAt - Date.now()) + 1000);
    return () => window.clearTimeout(t);
  }, [staleAt]);

  return {
    today,
    tomorrow,
    profile: profile.data,
    profileLoading: profile.isPending,
    profileError: profile.isError,
    wodToday: wods.data?.[0] ?? null,
    wodLoading: wods.isPending,
    wodError: wods.isError,
    planToday: planToday.data ?? null,
    planTomorrow: planTomorrow.data ?? null,
    // 계획·요청을 못 읽으면 받은 계획·진행 중 요청이 안 보인다 → 다시 받기를 막는다(한도 낭비·COACH_BUSY)
    planError: planToday.isError || planTomorrow.isError || requests.isError,
    requests: requests.data ?? [],
    latestRequest: latest && { ...latest, status: requestStatus(latest, now) },
    logs: logs.data ?? [],
    logsReady: logs.isSuccess,
    logsError: logs.isError,
    reload: invalidate,
    saveLog: saveLog.mutateAsync,
    savingLog: saveLog.isPending,
    requestPlan: requestPlan.mutateAsync,
    requestingPlan: requestPlan.isPending,
    saveProfile: saveProfile.mutateAsync,
    savingProfile: saveProfile.isPending,
  };
};
