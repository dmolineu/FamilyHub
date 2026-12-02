import { useState } from "react";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { useScreensaverStore } from "@/stores";

type DurationUnit = "minutes" | "hours";

const PRESETS: ReadonlyArray<{
  label: string;
  amount: number;
  unit: DurationUnit;
}> = [
  { label: "15 min", amount: 15, unit: "minutes" },
  { label: "30 min", amount: 30, unit: "minutes" },
  { label: "1 hr", amount: 1, unit: "hours" },
  { label: "2 hr", amount: 2, unit: "hours" },
];

const MAX_MINUTES = 24 * 60;
const MAX_HOURS = 24;

function clampAmount(value: number, unit: DurationUnit): number {
  const max = unit === "hours" ? MAX_HOURS : MAX_MINUTES;
  if (!Number.isFinite(value) || value < 1) return 1;
  return Math.min(max, Math.round(value));
}

function formatDuration(amount: number, unit: DurationUnit): string {
  const n = clampAmount(amount, unit);
  if (unit === "hours") return `${n} ${n === 1 ? "hour" : "hours"}`;
  return `${n} ${n === 1 ? "minute" : "minutes"}`;
}

interface ScreenLockSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Lets a parent lock the hub in screensaver for a chosen number of minutes or
 * hours. The screen stays locked until that timer runs out or a parent enters
 * their PIN again.
 */
export function ScreenLockSheet({ isOpen, onClose }: ScreenLockSheetProps) {
  const [unit, setUnit] = useState<DurationUnit>("minutes");
  const [amountText, setAmountText] = useState("30");
  const lockUntil = useScreensaverStore((s) => s.lockUntil);

  const parsed = Number.parseInt(amountText, 10);
  const amount = clampAmount(Number.isNaN(parsed) ? 1 : parsed, unit);
  const durationMs = amount * (unit === "hours" ? 60 : 1) * 60_000;

  const setUnitClean = (next: DurationUnit) => {
    setUnit(next);
    setAmountText(String(clampAmount(amount, next)));
  };

  const step = (delta: number) => {
    const stepSize = unit === "hours" ? 1 : 5;
    const next = clampAmount(amount + delta * stepSize, unit);
    setAmountText(String(next));
  };

  const applyPreset = (presetAmount: number, presetUnit: DurationUnit) => {
    setUnit(presetUnit);
    setAmountText(String(presetAmount));
  };

  const handleLock = async () => {
    lockUntil(Date.now() + durationMs);
    onClose();
  };

  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Lock screen"
      initialHeight="full"
    >
      <div className="space-y-5 py-2">
        <p className="text-sm text-muted-foreground">
          Locks FamilyHub in the screensaver until the timer runs out or a
          parent enters their PIN.
        </p>

        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => {
              const selected = unit === preset.unit && amount === preset.amount;
              return (
                <Button
                  key={preset.label}
                  type="button"
                  variant={selected ? "default" : "outline"}
                  className="min-h-11"
                  onClick={() => applyPreset(preset.amount, preset.unit)}
                >
                  {preset.label}
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="screen-lock-duration">How long</Label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 min-w-11 text-xl"
                  aria-label="Less time"
                  disabled={amount <= 1}
                  onClick={() => step(-1)}
                >
                  −
                </Button>
                <Input
                  id="screen-lock-duration"
                  type="text"
                  inputMode="numeric"
                  value={amountText}
                  onChange={(e) =>
                    setAmountText(e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  onBlur={() => setAmountText(String(amount))}
                  className="h-11 w-24 bg-input text-center text-lg font-semibold tabular-nums"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 min-w-11 text-xl"
                  aria-label="More time"
                  disabled={
                    amount >= (unit === "hours" ? MAX_HOURS : MAX_MINUTES)
                  }
                  onClick={() => step(1)}
                >
                  +
                </Button>
              </div>
            </div>

            <fieldset
              aria-label="Time unit"
              className="m-0 flex gap-2 border-0 p-0"
            >
              <Button
                type="button"
                variant={unit === "minutes" ? "default" : "outline"}
                className="min-h-11"
                aria-pressed={unit === "minutes"}
                onClick={() => setUnitClean("minutes")}
              >
                Minutes
              </Button>
              <Button
                type="button"
                variant={unit === "hours" ? "default" : "outline"}
                className="min-h-11"
                aria-pressed={unit === "hours"}
                onClick={() => setUnitClean("hours")}
              >
                Hours
              </Button>
            </fieldset>
          </div>
        </div>

        <ParentPinPad
          prompt="Who is locking the screen?"
          submitLabel={`Lock for ${formatDuration(amount, unit)}`}
          onSubmit={handleLock}
        />
      </div>
    </MobileSheet>
  );
}
