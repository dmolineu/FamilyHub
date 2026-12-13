import { Pause, Play, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import {
  formatTimerClock,
  remainingSeconds,
  useTimerStore,
} from "@/stores/timer-store";

const PRESETS = [
  { label: "Brush teeth", minutes: 2 },
  { label: "5 min", minutes: 5 },
  { label: "10 min", minutes: 10 },
  { label: "Homework", minutes: 15 },
  { label: "20 min", minutes: 20 },
  { label: "30 min", minutes: 30 },
];

export function TimersSheet({
  isOpen,
  onClose,
  nowMs,
}: {
  isOpen: boolean;
  onClose: () => void;
  nowMs: number;
}) {
  const timers = useTimerStore((s) => s.timers);
  const addTimer = useTimerStore((s) => s.addTimer);
  const togglePause = useTimerStore((s) => s.togglePause);
  const removeTimer = useTimerStore((s) => s.removeTimer);

  const [label, setLabel] = useState("");
  const [minutes, setMinutes] = useState("10");

  const handleAdd = () => {
    const mins = Number.parseFloat(minutes);
    if (!Number.isFinite(mins) || mins <= 0) return;
    addTimer(label.trim() || `${mins} min`, mins);
    setLabel("");
  };

  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Kitchen & Routine Timers"
      initialHeight="half"
    >
      <div className="space-y-5 pb-4">
        {/* Quick presets */}
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button
              key={p.label}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => addTimer(p.label, p.minutes)}
            >
              + {p.label}
            </Button>
          ))}
        </div>

        {/* Custom timer */}
        <div className="flex items-center gap-2">
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (e.g. Pasta)"
            className="h-10 flex-1 text-sm"
          />
          <Input
            type="number"
            min={1}
            max={180}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            className="h-10 w-20 text-sm"
            aria-label="Minutes"
          />
          <Button type="button" onClick={handleAdd} className="h-10 gap-1">
            <Plus className="h-4 w-4" />
            Start
          </Button>
        </div>

        {/* Active timers */}
        {timers.length > 0 && (
          <ul className="space-y-2">
            {timers.map((t) => {
              const rem = remainingSeconds(t, nowMs);
              const done = rem === 0;
              return (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {t.label}
                    </p>
                    <p
                      className={
                        done
                          ? "font-mono text-base font-bold text-red-600"
                          : "font-mono text-base font-bold text-primary"
                      }
                    >
                      {done ? "Time's up!" : formatTimerClock(rem)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {!done && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={t.endsAt ? "Pause timer" : "Resume timer"}
                        onClick={() => togglePause(t.id)}
                      >
                        {t.endsAt ? (
                          <Pause className="h-4 w-4" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove ${t.label}`}
                      onClick={() => removeTimer(t.id)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </MobileSheet>
  );
}
