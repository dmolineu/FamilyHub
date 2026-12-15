import { type PointerEvent, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { usePhotoUrl } from "@/api";

/** A finger that moves less than this is a tap, however it wobbles. */
const TAP_SLOP_PX = 15;
/** How far sideways a finger must go to change the photo. */
const SWIPE_PX = 50;

/** A photo the viewer can show. */
export interface ViewerPhoto {
  /** The photo's id, or a folder photo's id with its prefix, as the tiles load it. */
  id: string;
  /** What the photo is, read aloud: the tile's own words. */
  alt: string;
}

interface PhotoViewerProps {
  /** Every photo that can be swiped to, in the order the page shows them. */
  photos: ViewerPhoto[];
  /** Which of them is on screen. */
  index: number;
  /** Asked to move one photo on (1) or back (-1); the page stops at the ends. */
  onStep: (by: 1 | -1) => void;
  onClose: () => void;
}

/** One loaded photo; a hidden one is ready for the next swipe. */
function Slide({ photo, shown }: { photo: ViewerPhoto; shown: boolean }) {
  const url = usePhotoUrl(photo.id, "content");
  return (
    <div hidden={!shown} className="h-full w-full">
      {url && (
        <img
          src={url}
          alt={photo.alt}
          draggable={false}
          className="h-full w-full object-contain"
        />
      )}
    </div>
  );
}

/**
 * One photo over the whole screen, at its full size. A tap anywhere closes it;
 * swiping left shows the next photo and swiping right the previous one (user,
 * 2026-12-14). Escape and the arrow keys do the same. A drag too short or too
 * steep to be a swipe does nothing, so a half-made swipe never closes the photo.
 * Portalled to <body> so nothing in the app sits over it.
 */
export function PhotoViewer({
  photos,
  index,
  onStep,
  onClose,
}: PhotoViewerProps) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  /** The last touch was a drag, so the click some browsers send after it isn't a tap. */
  const dragged = useRef(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      dragged.current = false;
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") onStep(1);
      if (event.key === "ArrowLeft") onStep(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onStep]);

  const pointerDown = (event: PointerEvent) => {
    // A second finger doesn't restart the first one's swipe.
    if (start.current) return;
    dragged.current = false;
    start.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
  };

  const pointerUp = (event: PointerEvent) => {
    const from = start.current;
    if (!from || from.id !== event.pointerId) return;
    start.current = null;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.hypot(dx, dy) < TAP_SLOP_PX) return;
    dragged.current = true;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy)) return;
    onStep(dx < 0 ? 1 : -1);
  };

  const pointerCancel = () => {
    start.current = null;
  };

  const tap = () => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    onClose();
  };

  // The neighbours are loaded too, so a swipe doesn't flash a black screen.
  const first = Math.max(0, index - 1);
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo"
      className="fixed inset-0 z-[190] bg-black"
    >
      <button
        type="button"
        aria-label={`Close photo, ${photos[index].alt}`}
        onPointerDown={pointerDown}
        onPointerUp={pointerUp}
        onPointerCancel={pointerCancel}
        onPointerLeave={pointerCancel}
        onClick={tap}
        className="block h-full w-full touch-none select-none"
      >
        {photos.slice(first, index + 2).map((photo, i) => (
          <Slide key={photo.id} photo={photo} shown={first + i === index} />
        ))}
      </button>
    </div>,
    document.body,
  );
}
