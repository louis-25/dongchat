import { ChevronRight } from "lucide-react";
import { entrySummary, RPE_LABEL, shortDate } from "@/lib/coach-view";
import type { Movement, WorkoutLog } from "@/types/domain";

type Props = { logs: WorkoutLog[]; movements: Movement[] };

// 지난 기록(접혀 있음). 통계·차트는 비목표(스펙 §1).
export function WorkoutHistory({ logs, movements }: Props) {
  const name = new Map(movements.map((m) => [m.id, m.nameKo]));
  return (
    <details className="group">
      <summary className="pressable-row flex min-h-12 cursor-pointer list-none items-center gap-1 px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
        지난 기록
        <span className="text-muted-foreground">{logs.length > 0 && logs.length}</span>
        <ChevronRight className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-90" />
      </summary>
      {logs.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">아직 기록이 없어요. 운동을 마치면 남겨 보세요.</p>
      ) : (
        <ol className="flex flex-col divide-y px-4">
          {logs.map((l) => (
            <li key={l.id} className="flex flex-col gap-1 py-3 text-sm">
              <div className="flex items-baseline gap-2">
                <span className="font-medium tabular-nums">{shortDate(l.date)}</span>
                <span className="text-xs text-muted-foreground">{RPE_LABEL[l.rpe]}</span>
                {l.wodDone && <span className="ml-auto text-xs text-muted-foreground">와드 {l.wodResult ?? "완료"}</span>}
              </div>
              {l.entries.map((e, i) => (
                <p key={i} className="flex gap-2">
                  <span className="shrink-0">{name.get(e.movementId) ?? "동작"}</span>
                  <span className="tabular-nums text-muted-foreground">{entrySummary(e)}</span>
                </p>
              ))}
              {l.memo && <p className="whitespace-pre-line text-muted-foreground">{l.memo}</p>}
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}
