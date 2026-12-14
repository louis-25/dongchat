"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

// dismissible=false: Esc·바깥 클릭으로 닫히지 않는다(필수 입력 시트). 닫기는 open=false로만.
type SheetProps = { open: boolean; onClose: () => void; title?: string; className?: string; dismissible?: boolean; children: React.ReactNode };

// 아래에서 올라오는 시트. 네이티브 <dialog>(포커스 가두기·Esc·뒤 화면 비활성)를 쓴다.
export function Sheet({ open, onClose, title, className, dismissible = true, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      // React는 안쪽 dialog(시트 안의 시트)의 cancel·close도 바깥 핸들러에 전달한다 → 자기 것만 처리
      onCancel={(e) => e.target === ref.current && !dismissible && e.preventDefault()}
      // Chrome은 Esc를 연달아 누르면 cancel을 막아도 닫는다 → 닫히면 다시 연다
      onClose={(e) => e.target === ref.current && (dismissible ? onClose() : open && ref.current?.showModal())}
      onClick={(e) => dismissible && e.target === ref.current && onClose()} // 바깥(backdrop) 클릭
      aria-label={title}
      className={cn(
        "fixed inset-x-0 bottom-0 top-auto m-0 mx-auto w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-t-2xl border-0 bg-card p-0 text-card-foreground backdrop:bg-black/40",
        className,
      )}
    >
      <div className="px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border" aria-hidden />
        {title && <h2 className="mb-3 text-base font-semibold">{title}</h2>}
        {children}
      </div>
    </dialog>
  );
}
