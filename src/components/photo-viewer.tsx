import { X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { usePhotoUrl } from "@/api";
import { Button } from "@/components/ui/button";

interface PhotoViewerProps {
  /** The photo's id, or a folder photo's id with its prefix, as the tiles load it. */
  id: string;
  /** What the photo is, read aloud: the tile's own words. */
  alt: string;
  onClose: () => void;
}

/**
 * One photo over the whole screen, at its full size, with an X to close it
 * (user, 2026-12-14). Escape closes it too. Portalled to <body> so nothing in the
 * app sits over it.
 */
export function PhotoViewer({ id, alt, onClose }: PhotoViewerProps) {
  const url = usePhotoUrl(id, "content");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo"
      className="fixed inset-0 z-[190] flex items-center justify-center bg-black"
    >
      {url && (
        <img src={url} alt={alt} className="h-full w-full object-contain" />
      )}
      <Button
        type="button"
        variant="secondary"
        size="icon-lg"
        aria-label="Close photo"
        onClick={onClose}
        className="absolute top-4 right-4 min-h-14 min-w-14 rounded-full bg-background/85 shadow-lg backdrop-blur-sm"
      >
        <X className="h-7 w-7" />
      </Button>
    </div>,
    document.body,
  );
}
