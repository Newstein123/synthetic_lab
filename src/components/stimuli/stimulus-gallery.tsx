"use client";

import { ImageOff } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/utils";

export interface GalleryItem {
  key: string;
  ref?: string;
  caption: string;
  url: string | null;
}

/** Read-only grid of screens shown to participants. URLs are short-lived signed URLs. */
export function StimulusGallery({ items, className }: { items: GalleryItem[]; className?: string }) {
  const t = useMessages().experiments;
  if (!items.length) return null;
  return (
    <ul className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {items.map((s) => (
        <li key={s.key} className="overflow-hidden rounded-lg border bg-card print:break-inside-avoid">
          {s.url ? (
            <a href={s.url} target="_blank" rel="noreferrer" className="block bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL, not optimisable */}
              <img src={s.url} alt={s.caption} className="aspect-video w-full object-contain object-top" loading="lazy" />
            </a>
          ) : (
            <div className="flex aspect-video items-center justify-center bg-muted text-muted-foreground">
              <ImageOff className="size-5" aria-label={t.imageUnavailable} />
            </div>
          )}
          <p className="px-3 py-2 text-xs">
            {s.ref && <span className="mr-1.5 font-mono font-semibold text-primary">{s.ref}</span>}
            {s.caption}
          </p>
        </li>
      ))}
    </ul>
  );
}
