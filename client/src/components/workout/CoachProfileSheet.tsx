"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import useToast from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/error-handler";
import { cn } from "@/lib/utils";
import type { CoachGoal, CoachLevel, CoachProfile, DomainError, Injury, OneRmKey } from "@/types/domain";

type Props = {
  open: boolean;
  /** 없으면 닫을 수 없다(첫 진입 — 프로필이 계획의 기반) */
  onClose?: () => void;
  profile: CoachProfile | null;
  onSave: (p: CoachProfile) => Promise<unknown>;
  saving: boolean;
};

const LEVELS: [CoachLevel, string][] = [["beginner", "입문"], ["intermediate", "중급"], ["advanced", "상급"]];
const GOALS: [CoachGoal, string][] = [["strength", "근력"], ["conditioning", "체력"], ["weight_loss", "체중 감량"], ["gymnastics", "체조 동작"]];
const INJURIES: [Injury, string][] = [
  ["shoulder", "어깨"], ["lower_back", "허리"], ["knee", "무릎"], ["wrist", "손목"],
  ["elbow", "팔꿈치"], ["hip", "고관절"], ["ankle", "발목"], ["neck", "목"],
];
const ONE_RM: [OneRmKey, string][] = [
  ["back_squat", "백스쿼트"], ["deadlift", "데드리프트"], ["clean", "클린"], ["snatch", "스내치"], ["strict_press", "스트릭트 프레스"],
];

export function CoachProfileSheet({ open, onClose, ...rest }: Props) {
  return (
    <Sheet open={open} onClose={onClose ?? (() => {})} dismissible={!!onClose} title="코칭 프로필">
      {open && <ProfileForm onDone={onClose} {...rest} />}
    </Sheet>
  );
}

const chip = (on: boolean) => cn("pressable min-h-11 rounded-lg px-3 text-sm", on ? "bg-primary font-semibold text-primary-foreground" : "bg-muted");

function ProfileForm({ onDone, profile, onSave, saving }: Omit<Props, "open" | "onClose"> & { onDone?: () => void }) {
  const toast = useToast();
  const [level, setLevel] = useState<CoachLevel | null>(profile?.level ?? null);
  const [goal, setGoal] = useState<CoachGoal | null>(profile?.goal ?? null);
  const [injuries, setInjuries] = useState<Injury[]>(profile?.injuries ?? []);
  const [injuryNote, setInjuryNote] = useState(profile?.injuryNote ?? "");
  const [oneRm, setOneRm] = useState<Partial<Record<OneRmKey, string>>>(() =>
    Object.fromEntries(Object.entries(profile?.oneRm ?? {}).map(([k, v]) => [k, String(v)])),
  );
  const [days, setDays] = useState<number | null>(profile?.daysPerWeek ?? null);
  const [tried, setTried] = useState(false);

  const rm = Object.fromEntries(
    Object.entries(oneRm).filter(([, v]) => v?.trim()).map(([k, v]) => [k, Number(v)]),
  ) as Partial<Record<OneRmKey, number>>;
  const rmBad = Object.values(rm).some((v) => !Number.isFinite(v) || v < 1 || v > 500);
  const error =
    level === null ? "경력을 골라 주세요." : goal === null ? "목표를 골라 주세요." : days === null ? "주당 운동 일수를 골라 주세요." : rmBad ? "1RM은 1~500kg으로 입력해 주세요." : null;

  const submit = async () => {
    setTried(true);
    if (error || level === null || goal === null || days === null) return;
    try {
      await onSave({ level, goal, injuries, injuryNote: injuryNote.trim() || null, oneRm: rm, daysPerWeek: days });
      toast.success("코칭 프로필을 저장했어요");
      onDone?.();
    } catch (e) {
      toast.error(getErrorMessage(e as DomainError));
    }
  };

  const section = "mb-2 text-sm font-medium";
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!saving) void submit();
      }}
    >
      <p className="-mt-1 text-sm text-muted-foreground">코치가 계획을 짤 때 보는 정보예요. 1분이면 끝나요.</p>
      <fieldset>
        <legend className={section}>
          운동 경력 <span className="font-normal text-muted-foreground">(입문은 6개월 미만)</span>
        </legend>
        <div className="grid grid-cols-3 gap-1.5">
          {LEVELS.map(([v, l]) => (
            <button key={v} type="button" aria-pressed={level === v} onClick={() => setLevel(v)} className={chip(level === v)}>
              {l}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className={section}>목표</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {GOALS.map(([v, l]) => (
            <button key={v} type="button" aria-pressed={goal === v} onClick={() => setGoal(v)} className={chip(goal === v)}>
              {l}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className={section}>
          부상·불편한 곳 <span className="font-normal text-muted-foreground">(여러 개)</span>
        </legend>
        <div className="grid grid-cols-4 gap-1.5">
          {INJURIES.map(([v, l]) => {
            const on = injuries.includes(v);
            return (
              <button key={v} type="button" aria-pressed={on} onClick={() => setInjuries((p) => (on ? p.filter((x) => x !== v) : [...p, v]))} className={chip(on)}>
                {l}
              </button>
            );
          })}
        </div>
        <Input
          value={injuryNote}
          onChange={(e) => setInjuryNote(e.target.value)}
          maxLength={200}
          placeholder="메모 (예: 오른쪽 어깨 머리 위로 들 때 찌릿)"
          aria-label="부상 메모"
          className="mt-2 h-11"
        />
      </fieldset>
      <fieldset>
        <legend className={section}>
          1RM <span className="font-normal text-muted-foreground">(아는 것만, kg)</span>
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {ONE_RM.map(([k, l]) => (
            <label key={k} className="flex flex-col gap-1 text-xs text-muted-foreground">
              {l}
              <Input
                inputMode="decimal"
                value={oneRm[k] ?? ""}
                onChange={(e) => setOneRm((p) => ({ ...p, [k]: e.target.value }))}
                className="h-11 text-base tabular-nums text-foreground"
              />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className={section}>주당 운동 일수</legend>
        <div className="grid grid-cols-7 gap-1">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <button key={d} type="button" aria-pressed={days === d} aria-label={`주 ${d}일`} onClick={() => setDays(d)} className={cn(chip(days === d), "px-0 tabular-nums")}>
              {d}
            </button>
          ))}
        </div>
      </fieldset>
      {tried && error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="h-12 text-base" loading={saving}>
        저장
      </Button>
      <p className="text-xs leading-relaxed text-muted-foreground">
        코칭 프로필, 운동 기록·메모, 코치 방 대화를 계획을 만들기 위해 AI(Anthropic)에 보내요. 이름은 보내지 않아요.
      </p>
    </form>
  );
}
