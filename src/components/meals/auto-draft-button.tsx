import { Sparkles } from "lucide-react";
import { useState } from "react";
import {
  type AutoDraftDay,
  useAutoDraftApply,
  useAutoDraftPreview,
  useAutoDraftStatus,
} from "@/api/hooks/use-auto-draft";
import { Button } from "@/components/ui/button";
import { ResponsiveFormDialog } from "@/components/ui/responsive-form-dialog";
import { toast } from "@/components/ui/toaster";

function weekday(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "long",
  });
}

function shortDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/**
 * Auto-draft week: Claude proposes dinners for the evenings that have none, from the
 * family's Mealie recipes; untick any, then add the rest. Days that have a dinner are
 * never touched. Hidden until the server has a model and Mealie set up.
 */
export function AutoDraftButton({ weekStartDate }: { weekStartDate: string }) {
  const { data: status } = useAutoDraftStatus();
  const preview = useAutoDraftPreview();
  const apply = useAutoDraftApply();
  const [open, setOpen] = useState(false);
  const [dropped, setDropped] = useState<Set<string>>(new Set());

  if (!status?.available) return null;

  const start = () => {
    setDropped(new Set());
    setOpen(true);
    preview.mutate(weekStartDate);
  };

  const days: AutoDraftDay[] = preview.data?.data.days ?? [];
  const kept = days.filter((d) => !dropped.has(d.date));
  const alreadyPlanned = preview.data?.data.alreadyPlanned ?? [];

  const toggle = (date: string) =>
    setDropped((current) => {
      const next = new Set(current);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });

  const addDinners = () =>
    apply.mutate(
      {
        weekStartDate,
        days: kept.map((d) => ({ dayIndex: d.dayIndex, recipeId: d.recipeId })),
      },
      {
        onSuccess: (result) => {
          const skipped = result.data.skipped.length;
          toast({
            title:
              result.message +
              (skipped
                ? ` (${skipped} skipped: they had a dinner by then)`
                : ""),
          });
          setOpen(false);
        },
        onError: (err) =>
          toast({
            title: err instanceof Error ? err.message : "Could not add dinners",
            variant: "destructive",
          }),
      },
    );

  let body: React.ReactNode;
  if (preview.isPending) {
    body = (
      <p className="text-sm text-muted-foreground">
        Thinking up the week… this can take a minute.
      </p>
    );
  } else if (preview.isError) {
    body = (
      <p className="text-sm text-destructive">
        {preview.error instanceof Error
          ? preview.error.message
          : "Auto-Draft unavailable right now."}
      </p>
    );
  } else if (days.length === 0) {
    body = (
      <p className="text-sm text-muted-foreground">
        {alreadyPlanned.length === 7
          ? "Every evening already has a dinner."
          : "No dinners to suggest this time."}
      </p>
    );
  } else {
    body = (
      <ul className="flex flex-col gap-2">
        {days.map((day) => (
          <li key={day.date}>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5"
                checked={!dropped.has(day.date)}
                onChange={() => toggle(day.date)}
                aria-label={`${weekday(day.date)}: ${day.recipeTitle}`}
              />
              <span className="min-w-0">
                <span className="block text-xs font-medium uppercase text-muted-foreground">
                  {shortDay(day.date)}
                  {day.busyEvening ? " · busy evening" : ""}
                </span>
                <span className="block font-semibold text-foreground">
                  {day.recipeTitle}
                </span>
                {day.reason && (
                  <span className="block text-sm text-muted-foreground">
                    {day.reason}
                  </span>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={start}>
        <Sparkles className="mr-1.5 h-4 w-4" />
        Auto-draft week
      </Button>
      <ResponsiveFormDialog
        open={open}
        onOpenChange={setOpen}
        title="Auto-draft week"
        dialogClassName="max-w-xl"
      >
        <div className="flex flex-col gap-4">
          {body}
          {alreadyPlanned.length > 0 && alreadyPlanned.length < 7 && (
            <p className="text-xs text-muted-foreground">
              {alreadyPlanned.map(weekday).join(", ")}{" "}
              {alreadyPlanned.length === 1 ? "already has" : "already have"} a
              dinner; {alreadyPlanned.length === 1 ? "it stays" : "they stay"}{" "}
              as planned.
            </p>
          )}
          {days.length > 0 && (
            <Button
              type="button"
              disabled={kept.length === 0 || apply.isPending}
              onClick={addDinners}
            >
              Add {kept.length} dinner{kept.length === 1 ? "" : "s"}
            </Button>
          )}
        </div>
      </ResponsiveFormDialog>
    </>
  );
}
