"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, FileQuestion, PlayCircle, X } from "lucide-react";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { siteUpdatesAdapter } from "@/lib/api/adapters/site-updates-adapter";
import type { SiteUpdateMedia } from "@/types/domain/site-update";
import { cn } from "@/lib/utils/cn";

/**
 * Renders one `SiteUpdate`'s photos/videos as a responsive tile grid.
 * Mirrors `DocumentPreviewArea`'s file-type branching (image → `<img>`,
 * otherwise a native player/fallback) but for N media items instead of one.
 * A tile with no in-memory object URL (every seeded demo record, and any
 * real record after a reload) shows an explicit "no file on record" state —
 * never a fake/broken preview. See docs/FILE_UPLOADS.md and
 * docs/OPEN_QUESTIONS.md for why this mock has no persistent file storage.
 *
 * Clicking a tile with a file opens a full-size viewer (`MediaLightbox`) with
 * previous/next, arrow keys and Escape. `enableViewer={false}` is for a grid
 * that already sits inside a clickable card (the Site Updates feed card opens
 * its own detail panel, which has the enlargeable grid) — a button inside a
 * button is invalid markup and would fight the card's own click.
 */
export function SiteUpdateMediaGrid({
  media,
  compact = false,
  enableViewer = true,
}: {
  media: SiteUpdateMedia[];
  compact?: boolean;
  enableViewer?: boolean;
}) {
  const [viewerIndex, setViewerIndex] = React.useState<number | null>(null);

  if (media.length === 0) {
    return (
      <div className="flex h-24 items-center justify-center rounded-card border border-dashed border-border bg-surface-muted text-xs text-ink-muted">
        No photos or videos attached
      </div>
    );
  }

  return (
    <div className={cn("grid gap-2", compact ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-3")}>
      {media.map((item, index) => (
        <SiteUpdateMediaTile
          key={item.id}
          media={item}
          compact={compact}
          onOpen={enableViewer ? () => setViewerIndex(index) : undefined}
        />
      ))}
      {viewerIndex !== null && (
        <MediaLightbox media={media} index={viewerIndex} onIndexChange={setViewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </div>
  );
}

function SiteUpdateMediaTile({
  media,
  compact,
  onOpen,
}: {
  media: SiteUpdateMedia;
  compact: boolean;
  onOpen?: () => void;
}) {
  const previewUrl = siteUpdatesAdapter.getPreviewUrl(media.id);
  const clickable = Boolean(onOpen && previewUrl);

  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-card border border-border bg-surface-muted",
        compact ? "aspect-square" : "aspect-video sm:aspect-square",
        clickable && "cursor-zoom-in",
      )}
      title={media.caption ?? media.fileName}
    >
      {clickable && (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`View ${media.caption ?? media.fileName} full size`}
          className="absolute inset-0 z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-red"
        />
      )}
      {previewUrl && media.type === "photo" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={previewUrl} alt={media.caption ?? media.fileName} className="h-full w-full object-cover" />
      )}

      {previewUrl && media.type === "video" && (
        <>
          <video src={previewUrl} className="h-full w-full object-cover" muted />
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
            <PlayCircle className="h-8 w-8 text-white drop-shadow" aria-hidden />
          </span>
        </>
      )}

      {!previewUrl && (
        <div className="flex h-full flex-col items-center justify-center gap-1 p-2 text-center">
          <FileQuestion className="h-5 w-5 text-ink-muted" aria-hidden />
          <span className="text-[10px] leading-tight text-ink-muted">No file on record</span>
        </div>
      )}

      {media.type === "video" && !compact && (
        <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
          Video
        </span>
      )}
    </div>
  );
}

/**
 * Full-size viewer for one grid's media. Portalled to `document.body` so it
 * is never clipped by a transformed parent (the Site Update detail panel is a
 * slide-over). Escape and focus handling come from `useFocusTrap`; the
 * left/right arrow keys and the on-screen arrows step through the same list.
 */
function MediaLightbox({
  media,
  index,
  onIndexChange,
  onClose,
}: {
  media: SiteUpdateMedia[];
  index: number;
  onIndexChange: (next: number) => void;
  onClose: () => void;
}) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  // Escape is handled below in the capture phase (so it closes only this viewer,
  // not a slide-over underneath it); the trap still handles Tab and focus return.
  useFocusTrap(true, panelRef, () => {});

  // Only items that have a file can be shown; step over the "no file" ones.
  const viewable = React.useMemo(
    () => media.map((item, i) => ({ item, i })).filter(({ item }) => Boolean(siteUpdatesAdapter.getPreviewUrl(item.id))),
    [media],
  );
  const position = Math.max(0, viewable.findIndex(({ i }) => i === index));
  const current = viewable[position];
  const step = React.useCallback(
    (delta: number) => {
      if (viewable.length < 2) return;
      const next = viewable[(position + delta + viewable.length) % viewable.length];
      if (next) onIndexChange(next.i);
    },
    [viewable, position, onIndexChange],
  );

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey, true);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = previous;
    };
  }, [step, onClose]);

  if (!current || typeof document === "undefined") return null;
  const url = siteUpdatesAdapter.getPreviewUrl(current.item.id);
  const label = current.item.caption ?? current.item.fileName;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="Close viewer" className="absolute inset-0 bg-black/85" onClick={onClose} />
      <div ref={panelRef} tabIndex={-1} className="relative flex max-h-full w-full max-w-5xl flex-col items-center gap-3 outline-none">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute -top-1 right-0 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
        {url && current.item.type === "photo" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={label} className="max-h-[80vh] max-w-full rounded-card object-contain" />
        )}
        {url && current.item.type === "video" && (
          <video src={url} controls autoPlay className="max-h-[80vh] max-w-full rounded-card" />
        )}
        <p className="text-center text-sm text-white">
          {label}
          {viewable.length > 1 && <span className="ml-2 text-white/70">{position + 1} / {viewable.length}</span>}
        </p>
        {viewable.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Previous"
              className="absolute left-0 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            >
              <ChevronLeft className="h-6 w-6" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Next"
              className="absolute right-0 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            >
              <ChevronRight className="h-6 w-6" aria-hidden />
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
