"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ScreenshotRow } from "@/lib/db/types";
import { formatDate } from "@/lib/format";
import { screenshotUrl } from "./run-utils";

export function ScreenshotDialog({
  shot,
  caption,
  onClose,
}: {
  shot: ScreenshotRow | null;
  caption?: string;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(shot)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-5xl">
        {shot && (
          <>
            <DialogHeader>
              <DialogTitle className="truncate pr-8">{shot.page_title || "Untitled page"}</DialogTitle>
              <DialogDescription className="break-all">
                {shot.page_url} · {formatDate(shot.created_at)} · {shot.width}×{shot.height}
              </DialogDescription>
            </DialogHeader>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={screenshotUrl(shot.id)} alt={shot.page_title} className="max-h-[70vh] w-full rounded-lg border object-contain" />
            {caption && <p className="text-sm text-muted-foreground">{caption}</p>}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
