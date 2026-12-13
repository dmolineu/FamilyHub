import { Gamepad2, Star } from "lucide-react";
import { useAlerts } from "@/api/hooks/use-alerts";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { memberColor } from "@/lib/member-color";
import type { FamilyColor } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAppStore, useThemeStore } from "@/stores";

const RING_SIZE = 54;
const STROKE = 4;
const RADIUS = (RING_SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Per-kid daily chore progress rings (inspired by the-burrow). Shows each kid's
 * avatar inside a live completion ring with remaining count, star balance, and
 * "Games ready!" / "Goal!" pills. Tapping jumps straight to Chores.
 */
export function FamilyProgressRings({ className }: { className?: string }) {
  const personId = useThemeStore((s) => s.person?.memberId ?? null);
  const { data } = useAlerts(null);

  const kids = (data?.memberProgress ?? []).filter(
    (m) =>
      (m.role === "KID" || m.choresTotal > 0) &&
      (personId === null || m.memberId === personId),
  );

  if (kids.length === 0) return null;

  return (
    <section
      aria-label="Daily chore progress"
      data-testid="family-progress-rings"
      className={cn(
        "rounded-2xl border border-border bg-card/90 p-3.5 shadow-xs",
        className,
      )}
    >
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Today&apos;s Progress
        </h2>
        <button
          type="button"
          onClick={() => useAppStore.getState().setActiveModule("chores")}
          className="text-xs font-semibold text-primary hover:underline"
        >
          Open Chores
        </button>
      </div>
      <div className="flex flex-wrap gap-3">
        {kids.map((kid) => {
          const pct =
            kid.choresTotal > 0
              ? Math.min(1, kid.choresDone / kid.choresTotal)
              : 1;
          const dashOffset = CIRCUMFERENCE * (1 - pct);
          const colorSpec = memberColor(kid.color as FamilyColor);
          const allDone = kid.choresTotal > 0 && kid.choresRemaining === 0;

          return (
            <button
              key={kid.memberId}
              type="button"
              onClick={() => useAppStore.getState().setActiveModule("chores")}
              className="flex min-w-[10.5rem] flex-1 items-center gap-3 rounded-xl border border-border/70 bg-background/60 px-3 py-2 text-left transition-colors hover:bg-muted/60"
            >
              <div
                className="relative flex shrink-0 items-center justify-center"
                style={{ width: RING_SIZE, height: RING_SIZE }}
              >
                <svg
                  width={RING_SIZE}
                  height={RING_SIZE}
                  className="-rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RADIUS}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={STROKE}
                    className="text-muted/60"
                  />
                  <circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RADIUS}
                    fill="none"
                    stroke={allDone ? "#10b981" : colorSpec.hex}
                    strokeWidth={STROKE}
                    strokeLinecap="round"
                    strokeDasharray={CIRCUMFERENCE}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <MemberAvatar
                    name={kid.name}
                    color={kid.color as FamilyColor}
                    avatarUrl={kid.avatarUrl ?? undefined}
                    hat={kid.hat ?? undefined}
                    className="h-9 w-9 text-xs"
                  />
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {kid.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {kid.choresTotal === 0
                    ? "No chores today"
                    : allDone
                      ? `All ${kid.choresTotal} done!`
                      : `${kid.choresDone}/${kid.choresTotal} done · ${kid.choresRemaining} left`}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                    <Star className="h-2.5 w-2.5 fill-current" />
                    {kid.stars}
                  </span>
                  {kid.gamesUnlocked && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <Gamepad2 className="h-2.5 w-2.5" />
                      Games
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
