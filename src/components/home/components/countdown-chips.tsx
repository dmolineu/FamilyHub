import { CalendarHeart } from "lucide-react";
import { useCountdowns } from "@/api/hooks/use-phase4";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores";

/** Upcoming event countdown chips toggled from Calendar Event Details. */
export function CountdownChips({ className }: { className?: string }) {
  const { data: countdowns = [] } = useCountdowns();
  if (countdowns.length === 0) return null;

  return (
    <div
      data-testid="countdown-chips"
      className={cn("flex flex-wrap gap-2", className)}
    >
      {countdowns.slice(0, 4).map((c) => {
        const label =
          c.daysRemaining === 0
            ? "Today"
            : c.daysRemaining === 1
              ? "Tomorrow"
              : `${c.daysRemaining}d`;
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => useAppStore.getState().setActiveModule("calendar")}
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
          >
            <CalendarHeart className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
            <span className="font-normal text-foreground">{c.title}</span>
          </button>
        );
      })}
    </div>
  );
}
