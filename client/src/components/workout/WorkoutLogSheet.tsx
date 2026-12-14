"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MovementArt } from "@/components/workout/MovementArt";
import { MovementDetailSheet } from "@/components/workout/MovementDetailSheet";
import { MovementPicker } from "@/components/workout/MovementPicker";
import useToast from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/error-handler";
import { lastEntry, recentFirst, RPE_LABEL } from "@/lib/coach-view";
import { cleanEntry, entryFields, validateEntry, type Field } from "@/lib/workout-entry";
import { cn } from "@/lib/utils";
import type { DomainError, Movement, Rpe, WorkoutEntryInput, WorkoutLog, WorkoutLogInput } from "@/types/domain";

type SaveResult = { logId: number; plan: "queued" | "limit" | "busy" };
type Props = {
  open: boolean;
  onClose: () => void;
  date: string;
  movements: Movement[];
  logs: WorkoutLog[]; // 최신 먼저
  onSave: (input: WorkoutLogInput) => Promise<SaveResult>;
  saving: boolean;
};

// 기록 시트. 열 때마다 새로 만든다(오늘 기록이 있으면 그 값으로 — 저장하면 덮어쓰므로).
export function WorkoutLogSheet({ open, onClose, ...rest }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="오늘 운동 기록">
      {open && <LogForm onClose={onClose} {...rest} />}
    </Sheet>
  );
}

const MAX_ENTRIES = 20;
const RPES = Object.keys(RPE_LABEL) as Rpe[];
const FIELD: Record<Field, { label: string; unit?: string; mode: "numeric" | "decimal" }> = {
  sets: { label: "세트", mode: "numeric" },
  reps: { label: "횟수", mode: "numeric" },
  weightKg: { label: "무게", unit: "kg", mode: "decimal" },
  durationSec: { label: "시간", unit: "초", mode: "numeric" },
  distanceM: { label: "거리", unit: "m", mode: "numeric" },
  calories: { label: "칼로리", unit: "cal", mode: "numeric" },
};
const PLAN_TOAST: Record<SaveResult["plan"], string> = {
  queued: "저장했어요. 코치가 내일 계획을 보내드릴게요",
  limit: "오늘은 계획을 더 만들 수 없어요. 기록은 저장됐어요",
  busy: "코치가 앞선 계획을 만드는 중이에요",
};

type Values = Partial<Record<Field, string>>;
type Item = { movement: Movement; values: Values };

const toValues = (e: WorkoutEntryInput | null): Values =>
  e ? Object.fromEntries((Object.keys(FIELD) as Field[]).map((f) => [f, e[f] == null ? "" : String(e[f])])) : {};
const toNumbers = (v: Values) =>
  Object.fromEntries(Object.entries(v).map(([k, s]) => [k, s?.trim() ? Number(s) : null])) as Partial<Record<Field, number | null>>;

function LogForm({ onClose, date, movements, logs, onSave, saving }: Omit<Props, "open">) {
  const toast = useToast();
  const existing = logs.find((l) => l.date === date) ?? null;
  const byId = new Map(movements.map((m) => [m.id, m]));
  const [items, setItems] = useState<Item[]>(() =>
    (existing?.entries ?? []).flatMap((e) => {
      const m = byId.get(e.movementId);
      return m ? [{ movement: m, values: toValues(e) }] : [];
    }),
  );
  const [wodDone, setWodDone] = useState(existing?.wodDone ?? false);
  const [wodResult, setWodResult] = useState(existing?.wodResult ?? "");
  const [rpe, setRpe] = useState<Rpe | null>(existing?.rpe ?? null);
  const [memo, setMemo] = useState(existing?.memo ?? "");
  const [tried, setTried] = useState(false);
  const [detail, setDetail] = useState<Movement | null>(null);
  const ordered = recentFirst(movements, logs);

  const selected = new Set(items.map((i) => i.movement.id));
  const errors = items.map((i) => validateEntry(i.movement.measure, toNumbers(i.values)));
  const emptyLog = items.length === 0 && !wodDone && memo.trim() === "";
  const formError = emptyLog ? "동작을 고르거나, 와드 여부나 메모를 남겨 주세요." : rpe === null ? "체감 강도를 골라 주세요." : null;

  const toggle = (m: Movement) =>
    setItems((prev) =>
      prev.some((i) => i.movement.id === m.id)
        ? prev.filter((i) => i.movement.id !== m.id)
        : prev.length >= MAX_ENTRIES
          ? prev
          : [...prev, { movement: m, values: toValues(lastEntry(logs, m.id)) }],
    );
  const setValue = (id: number, f: Field, v: string) =>
    setItems((prev) => prev.map((i) => (i.movement.id === id ? { ...i, values: { ...i.values, [f]: v } } : i)));

  const submit = async () => {
    setTried(true);
    if (formError || errors.some(Boolean) || rpe === null) return;
    try {
      const res = await onSave({
        date,
        rpe,
        memo: memo.trim() || null,
        wodDone,
        wodResult: wodDone ? wodResult.trim() || null : null,
        entries: items.map((i) => cleanEntry(i.movement.measure, i.movement.id, toNumbers(i.values))),
      });
      (res.plan === "queued" ? toast.success : toast.info)(PLAN_TOAST[res.plan]);
      onClose();
    } catch (e) {
      toast.error(getErrorMessage(e as DomainError));
    }
  };

  const section = "text-sm font-medium";
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!saving) void submit();
      }}
    >
      <MovementPicker movements={ordered} selected={selected} onToggle={toggle} onInfo={setDetail} />
      {items.length >= MAX_ENTRIES && <p className="text-xs text-muted-foreground">동작은 {MAX_ENTRIES}개까지 기록할 수 있어요.</p>}

      {items.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="고른 동작">
          {items.map(({ movement: m, values }, idx) => {
            const { required, optional } = entryFields(m.measure);
            return (
              <li key={m.id} className="rounded-xl bg-muted p-3">
                <div className="flex items-center gap-2">
                  <MovementArt slug={m.slug} category={m.category} size={32} animate={false} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.nameKo}</span>
                  <button type="button" onClick={() => toggle(m)} aria-label={`${m.nameKo} 빼기`} className="pressable -my-2 -mr-2 flex size-11 items-center justify-center text-muted-foreground">
                    <X className="size-4" />
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(Object.keys(FIELD) as Field[]).filter((f) => required.includes(f) || optional.includes(f)).map((f) => (
                    <label key={f} className="flex flex-col gap-1 text-xs text-muted-foreground">
                      <span>
                        {FIELD[f].label}
                        {FIELD[f].unit && ` (${FIELD[f].unit})`}
                        {optional.includes(f) && " · 선택"}
                      </span>
                      <Input
                        inputMode={FIELD[f].mode}
                        value={values[f] ?? ""}
                        onChange={(e) => setValue(m.id, f, e.target.value)}
                        aria-invalid={tried && !!errors[idx]}
                        className="h-11 bg-background text-base tabular-nums text-foreground"
                      />
                    </label>
                  ))}
                </div>
                {tried && errors[idx] && <p className="mt-1.5 text-xs text-destructive">{errors[idx]}</p>}
              </li>
            );
          })}
        </ul>
      )}

      <label className="flex min-h-11 items-center justify-between text-sm">
        <span className={section}>오늘 와드 했어요</span>
        <input type="checkbox" checked={wodDone} onChange={(e) => setWodDone(e.target.checked)} className="size-5 accent-primary" />
      </label>
      {wodDone && (
        <Input value={wodResult} onChange={(e) => setWodResult(e.target.value)} maxLength={50} placeholder="와드 결과 (예: 12:34, 5R+3)" aria-label="와드 결과" className="-mt-2 h-11" />
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className={cn(section, "mb-2")}>체감 강도</legend>
        <div className="grid grid-cols-4 gap-1.5">
          {RPES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={rpe === r}
              onClick={() => setRpe(r)}
              className={cn("pressable h-11 rounded-lg text-sm", rpe === r ? "bg-primary font-semibold text-primary-foreground" : "bg-muted")}
            >
              {RPE_LABEL[r]}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="flex flex-col gap-2">
        <span className={section}>메모</span>
        <textarea
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="컨디션, 아팠던 곳, 코치에게 하고 싶은 말"
          className="resize-none rounded-md border bg-transparent px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
        />
      </label>

      {tried && formError && <p className="text-sm text-destructive">{formError}</p>}
      <Button type="submit" className="h-12 text-base" loading={saving}>
        저장
      </Button>
      <MovementDetailSheet movement={detail} onClose={() => setDetail(null)} />
    </form>
  );
}
