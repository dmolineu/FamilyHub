import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import {
  getScreenVolume,
  type ScreenVolume,
  setScreenVolume,
} from "@/lib/games-agent";

export const KID_MAX_VOLUME = 75;
const VOLUME_STEP = 5;

interface WallVolumeSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Wall-only system volume control backed by the Pi's local helper.
 * Anyone can mute or adjust up to 75%; going above 75% requires a parent PIN.
 */
export function WallVolumeSheet({ isOpen, onClose }: WallVolumeSheetProps) {
  const [state, setState] = useState<ScreenVolume | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [parentUnlocked, setParentUnlocked] = useState(false);
  const [pendingVolume, setPendingVolume] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setError(null);
    setParentUnlocked(false);
    setPendingVolume(null);
    getScreenVolume()
      .then((next) => {
        if (!cancelled) setState(next);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Couldn't read volume.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const applyChange = async (opts: Parameters<typeof setScreenVolume>[0]) => {
    setError(null);
    try {
      const next = await setScreenVolume(opts);
      setState(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change volume.");
    }
  };

  const requestLevel = (target: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(target)));
    if (clamped > KID_MAX_VOLUME && !parentUnlocked) {
      setPendingVolume(clamped);
      return;
    }
    setPendingVolume(null);
    void applyChange({
      volume: clamped,
      maxVolume: parentUnlocked ? 100 : KID_MAX_VOLUME,
    });
  };

  const currentVolume = state?.volume ?? 50;
  const isMuted = state?.muted ?? false;

  const handleStep = (delta: number) => {
    const next = Math.max(0, Math.min(100, currentVolume + delta));
    requestLevel(next);
  };

  const handleParentUnlock = async () => {
    setParentUnlocked(true);
    const target = pendingVolume ?? Math.min(100, currentVolume + VOLUME_STEP);
    setPendingVolume(null);
    await applyChange({ volume: target, maxVolume: 100 });
  };

  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Wall volume"
      initialHeight={pendingVolume !== null ? "full" : "half"}
    >
      <div className="space-y-5 py-2">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant={isMuted ? "destructive" : "outline"}
              className="min-h-12 min-w-12"
              aria-label={isMuted ? "Unmute" : "Mute"}
              aria-pressed={isMuted}
              onClick={() => void applyChange({ toggleMute: true })}
            >
              {isMuted ? (
                <VolumeX className="h-6 w-6" />
              ) : (
                <Volume2 className="h-6 w-6" />
              )}
            </Button>
            <div>
              <div
                data-testid="wall-volume-value"
                className="text-2xl font-bold tabular-nums"
              >
                {state ? (isMuted ? "Muted" : `${currentVolume}%`) : "--"}
              </div>
              <p className="text-xs text-muted-foreground">
                {parentUnlocked
                  ? "Parent unlocked (up to 100%)"
                  : `Up to ${KID_MAX_VOLUME}% without PIN`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-12 min-w-12 text-2xl"
              aria-label="Volume down"
              disabled={state !== null && currentVolume <= 0}
              onClick={() => handleStep(-VOLUME_STEP)}
            >
              −
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-12 min-w-12 text-2xl"
              aria-label="Volume up"
              disabled={state !== null && currentVolume >= 100}
              onClick={() => handleStep(VOLUME_STEP)}
            >
              +
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <input
            type="range"
            aria-label="System volume"
            min={0}
            max={100}
            step={5}
            value={currentVolume}
            onChange={(e) => requestLevel(Number(e.target.value))}
            className="h-10 w-full cursor-pointer accent-primary"
          />
          <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
            <span>0%</span>
            <span>{KID_MAX_VOLUME}% (kid cap)</span>
            <span>100%</span>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        {pendingVolume !== null && (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">
                Parent PIN needed for volume above {KID_MAX_VOLUME}%
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPendingVolume(null)}
              >
                Cancel
              </Button>
            </div>
            <ParentPinPad
              prompt={`Who is raising volume to ${pendingVolume}%?`}
              submitLabel={`Set volume to ${pendingVolume}%`}
              onSubmit={handleParentUnlock}
            />
          </div>
        )}
      </div>
    </MobileSheet>
  );
}
