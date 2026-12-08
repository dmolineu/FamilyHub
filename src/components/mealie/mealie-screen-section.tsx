import { useMealieConfig } from "@/api";
import { Label } from "@/components/ui/label";
import { MEALIE_RETURN_MINUTES, useMealieStore } from "@/stores";

/**
 * The Screen tab's Mealie setting: how long Mealie may stay over FamilyHub on this
 * device before it goes back. Shown only when the server has Mealie set up.
 */
export function MealieScreenSection() {
  const config = useMealieConfig();
  const returnMinutes = useMealieStore((s) => s.returnMinutes);
  const setReturnMinutes = useMealieStore((s) => s.setReturnMinutes);

  if (!config.data?.data.enabled) return null;
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
        Mealie recipes
      </h3>
      <Label htmlFor="mealie-return">Go back to FamilyHub after</Label>
      <select
        id="mealie-return"
        value={String(returnMinutes)}
        onChange={(event) => setReturnMinutes(Number(event.target.value))}
        className="h-11 w-full rounded-lg border border-input bg-background px-3 text-[15px] leading-5 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {MEALIE_RETURN_MINUTES.map((minutes) => (
          <option key={minutes} value={String(minutes)}>
            {minutes} minutes
          </option>
        ))}
      </select>
      <p className="text-xs text-muted-foreground">
        A minute before, Mealie shows a Keep open button. This setting is for
        this device only.
      </p>
    </section>
  );
}
