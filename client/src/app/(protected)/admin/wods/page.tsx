"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import useToast from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/error-handler";
import { addDays, mondayOf, shortDate } from "@/lib/coach-view";
import { kstToday } from "@/lib/workout-entry";
import { adminGetCoachSettings, adminPostWeek, adminSetBoxRoom, adminUpsertWods, listWods } from "@/services/coach";
import { listWebhooks } from "@/services/admin";
import type { DomainError, Wod } from "@/types/domain";

type Mode = "wod" | "rest" | "none";
type Slot = { mode: Mode; title: string; content: string };
const EMPTY: Slot = { mode: "none", title: "", content: "" };
const MODES: { value: Mode; label: string }[] = [
  { value: "wod", label: "와드" },
  { value: "rest", label: "휴식" },
  { value: "none", label: "비움" },
];

const toSlot = (w?: Wod): Slot => (!w ? EMPTY : w.isRest ? { ...EMPTY, mode: "rest" } : { mode: "wod", title: w.title ?? "", content: w.content ?? "" });

// 주간 와드 등록. 와드=행 저장, 휴식=isRest 행, 비움=행 없음(저장 시 DB가 그 주의 빠진 날을 지운다).
export default function AdminWodsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [weekStart, setWeekStart] = useState(() => mondayOf(kstToday()));
  const [edits, setEdits] = useState<{ week: string; slots: Slot[] } | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const wodsKey = ["admin", "wods", weekStart] as const;
  const { data: wods, isPending, isError, refetch } = useQuery({ queryKey: wodsKey, queryFn: () => listWods(weekStart, addDays(weekStart, 6)) });
  const { data: settings } = useQuery({ queryKey: ["admin", "coach-settings"], queryFn: adminGetCoachSettings });
  const { data: roomData } = useQuery({ queryKey: ["admin", "webhooks"], queryFn: listWebhooks });

  const saved = days.map((d) => toSlot(wods?.find((w) => w.date === d)));
  const dirty = edits?.week === weekStart;
  const slots = dirty ? edits.slots : saved;
  const setSlot = (i: number, patch: Partial<Slot>) => setEdits({ week: weekStart, slots: slots.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  const fail = (e: unknown) => toast.error(getErrorMessage(e as DomainError));
  const save = useMutation({
    mutationFn: () => {
      const items: Wod[] = [];
      slots.forEach((s, i) => {
        if (s.mode === "rest") items.push({ date: days[i], isRest: true, title: null, content: null });
        if (s.mode === "wod") items.push({ date: days[i], isRest: false, title: s.title.trim(), content: s.content.trim() });
      });
      return adminUpsertWods(weekStart, items);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "wods"] });
      void queryClient.invalidateQueries({ queryKey: ["coach", "wods"] });
      setEdits(null);
      toast.success("저장했습니다.");
    },
    onError: fail,
  });
  const post = useMutation({ mutationFn: () => adminPostWeek(weekStart), onSuccess: () => toast.success("단체방에 올렸습니다."), onError: fail });
  const setRoom = useMutation({
    mutationFn: (id: number | null) => adminSetBoxRoom(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "coach-settings"] });
      toast.success("단체방을 바꿨습니다.");
    },
    onError: fail,
  });

  const boxRoomId = settings?.boxRoomId ?? null;
  const rooms = roomData?.rooms ?? [];
  const thisWeek = mondayOf(kstToday());

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>박스 단체방</CardTitle>
        </CardHeader>
        <CardContent>
          <select
            value={boxRoomId ?? ""}
            onChange={(e) => setRoom.mutate(e.target.value ? Number(e.target.value) : null)}
            disabled={setRoom.isPending}
            aria-label="박스 단체방"
            className="h-9 w-full max-w-sm rounded-md border bg-background px-2 text-sm"
          >
            <option value="">지정 안 함</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name ?? `그룹방 #${r.id}`} ({r.memberCount}명)
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>주간 와드</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" aria-label="이전 주" onClick={() => setWeekStart(addDays(weekStart, -7))}>
              ‹
            </Button>
            <Button size="sm" variant="outline" disabled={weekStart === thisWeek} onClick={() => setWeekStart(thisWeek)}>
              이번 주
            </Button>
            <Button size="sm" variant="outline" aria-label="다음 주" onClick={() => setWeekStart(addDays(weekStart, 7))}>
              ›
            </Button>
            <span className="text-xs text-muted-foreground">
              {shortDate(weekStart)} ~ {shortDate(days[6])}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {isError && !wods ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-destructive">
              와드를 불러오지 못했어요. 저장하면 그 주의 다른 날이 지워질 수 있어 편집을 막았어요.
              <Button size="sm" variant="outline" onClick={() => void refetch()}>
                다시 시도
              </Button>
            </div>
          ) : isPending ? (
            <div className="text-sm text-muted-foreground">불러오는 중…</div>
          ) : (
            days.map((d, i) => (
              <div key={d} className="space-y-2 rounded border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-auto text-sm font-semibold">{shortDate(d)}</span>
                  {MODES.map((m) => (
                    <Button key={m.value} size="sm" variant={slots[i].mode === m.value ? "default" : "outline"} onClick={() => setSlot(i, { mode: m.value })}>
                      {m.label}
                    </Button>
                  ))}
                </div>
                {slots[i].mode === "wod" && (
                  <>
                    <Input value={slots[i].title} onChange={(e) => setSlot(i, { title: e.target.value })} placeholder="제목 (예: Fran)" maxLength={40} aria-label={`${shortDate(d)} 제목`} />
                    <textarea
                      value={slots[i].content}
                      onChange={(e) => setSlot(i, { content: e.target.value })}
                      placeholder="내용"
                      maxLength={2000}
                      rows={4}
                      aria-label={`${shortDate(d)} 내용`}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </>
                )}
              </div>
            ))
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button loading={save.isPending} disabled={!wods || !dirty} onClick={() => save.mutate()}>
              저장
            </Button>
            <Button variant="outline" loading={post.isPending} disabled={boxRoomId === null || dirty} onClick={() => post.mutate()}>
              단체방에 올리기
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {boxRoomId === null ? "박스 단체방을 먼저 지정해 주세요." : dirty ? "저장하지 않은 변경이 있어요. 저장한 뒤 올려 주세요." : "저장된 주간 와드를 단체방에 메시지로 올립니다."}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
