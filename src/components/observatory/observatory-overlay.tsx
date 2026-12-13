import { ArrowLeft, ExternalLink, Radar } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useDisplayStore } from "@/stores/display-store";

interface ObservatoryOverlayProps {
  webUrl: string;
  onClose: () => void;
}

const WALL_IDLE_CLOSE_MS = 15 * 60 * 1000;

/**
 * Fullscreen framed launcher for the Home Lab Observatory (PIN-gated from the
 * sidebar). In wall mode, sandboxes the iframe without `allow-popups` so cards
 * cannot trap the kiosk in an uncloseable browser window, and auto-returns to
 * FamilyHub after 15 minutes of inactivity.
 */
export function ObservatoryOverlay({
  webUrl,
  onClose,
}: ObservatoryOverlayProps) {
  const isWall = useDisplayStore((s) => s.mode === "wall");

  useEffect(() => {
    if (!isWall) return;
    let timer = setTimeout(onClose, WALL_IDLE_CLOSE_MS);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(onClose, WALL_IDLE_CLOSE_MS);
    };
    window.addEventListener("pointerdown", reset, { passive: true });
    window.addEventListener("keydown", reset, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, [isWall, onClose]);

  return (
    <div
      role="dialog"
      aria-label="Home Lab Observatory"
      className="fixed inset-0 z-50 flex flex-col bg-background"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="min-h-10 gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to FamilyHub
          </Button>
          <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Radar className="h-4 w-4 text-primary" />
            Home Lab Observatory
          </span>
        </div>
        {!isWall && (
          <a
            href={webUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Open in new tab
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </header>

      <iframe
        src={webUrl}
        title="Home Lab Observatory"
        sandbox={
          isWall ? "allow-scripts allow-same-origin allow-forms" : undefined
        }
        className="h-full w-full flex-1 border-0 bg-background"
      />
    </div>
  );
}
