"use client";

import { ExternalLink } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { MovementArt } from "@/components/workout/MovementArt";
import { youtubeSearchUrl } from "@/lib/workout-entry";
import type { Movement } from "@/types/domain";

type Props = { movement: Movement | null; onClose: () => void };

// 동작 카드 상세: 움직이는 그림, 요령, 영상 링크.
export function MovementDetailSheet({ movement, onClose }: Props) {
  return (
    <Sheet open={movement !== null} onClose={onClose} title={movement?.nameKo}>
      {movement && (
        <div className="flex flex-col items-center gap-3 pb-1">
          <MovementArt slug={movement.slug} category={movement.category} size={160} label={movement.nameKo} className="text-foreground" />
          <p className="text-sm text-muted-foreground">{movement.nameEn}</p>
          <p className="text-center text-[15px] leading-relaxed">{movement.cue}</p>
          <Button asChild variant="outline" className="h-11 w-full">
            <a href={movement.videoUrl ?? youtubeSearchUrl(movement.nameEn)} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              영상 보기
            </a>
          </Button>
        </div>
      )}
    </Sheet>
  );
}
