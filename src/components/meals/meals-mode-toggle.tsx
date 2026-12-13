import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type ModuleType, useAppStore } from "@/stores";

export type MealsMode = Extract<ModuleType, "meals" | "recipes">;

const MODES: { module: MealsMode; label: string }[] = [
  { module: "meals", label: "Meal Planning" },
  { module: "recipes", label: "Recipes" },
];

interface MealsModeToggleProps {
  /** The view showing the toggle; each view passes its own, so it is right on first paint. */
  current: MealsMode;
  className?: string;
}

/**
 * Two-part "Meal Planning | Recipes" toggle on the Meals page. Recipes has no nav entry
 * of its own since 2026-12-13 (user): it is a view inside Meals, and this is how you get
 * there and back. It switches the app's active module, so the flows that already jump
 * between the two (add a recipe to the plan, create a recipe from a slot) still work.
 */
export function MealsModeToggle({ current, className }: MealsModeToggleProps) {
  const setActiveModule = useAppStore((state) => state.setActiveModule);

  return (
    <fieldset
      aria-label="Meals view"
      className={cn(
        "m-0 inline-flex min-w-0 shrink-0 overflow-hidden rounded-lg border border-border bg-card p-0",
        className,
      )}
    >
      {MODES.map(({ module, label }) => {
        const isCurrent = current === module;
        return (
          <Button
            key={module}
            type="button"
            variant={isCurrent ? "default" : "ghost"}
            aria-pressed={isCurrent}
            className="min-h-11 rounded-none px-4"
            onClick={() => {
              if (!isCurrent) setActiveModule(module);
            }}
          >
            {label}
          </Button>
        );
      })}
    </fieldset>
  );
}
