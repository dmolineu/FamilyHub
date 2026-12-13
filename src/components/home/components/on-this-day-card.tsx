import { Sparkles } from "lucide-react";
import { useOnThisDayMemories } from "@/api/hooks/use-phase4";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores";

/** "On This Day" photo memories from previous years (inspired by the-burrow). */
export function OnThisDayCard({ className }: { className?: string }) {
  const { data: memories = [] } = useOnThisDayMemories();
  if (memories.length === 0) return null;

  return (
    <section
      data-testid="on-this-day-card"
      className={cn(
        "rounded-2xl border border-border bg-card/90 p-3.5 shadow-xs",
        className,
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-amber-500" />
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            On This Day
          </h2>
        </div>
        <button
          type="button"
          onClick={() => useAppStore.getState().setActiveModule("photos")}
          className="text-xs font-semibold text-primary hover:underline"
        >
          Photos
        </button>
      </div>
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {memories.map((m) => (
          <div
            key={m.id}
            className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-border bg-muted"
          >
            <img
              src={m.thumbnailUrl}
              alt={`Memory from ${m.yearsAgo} year${m.yearsAgo === 1 ? "" : "s"} ago`}
              className="h-full w-full object-cover"
              loading="lazy"
            />
            <span className="absolute bottom-1 left-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {m.yearsAgo}y ago
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
