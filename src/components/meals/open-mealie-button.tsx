import { useMealieConfig } from "@/api";
import { Button } from "@/components/ui/button";
import { useMealieStore } from "@/stores";

/**
 * "Open Mealie" for the Meal Planning view, matching the Recipes view's button: parents
 * only, behind the PIN (decided 2026-11-30). Renders nothing while the server has no Mealie.
 */
export function OpenMealieButton() {
  const config = useMealieConfig();
  const openMealie = useMealieStore((state) => state.open);
  const webUrl = config.data?.data.enabled ? config.data.data.webUrl : null;
  if (!webUrl) return null;

  return (
    <Button
      type="button"
      variant="outline"
      className="min-h-11"
      onClick={() => openMealie(webUrl, { needsPin: true })}
    >
      Open Mealie
    </Button>
  );
}
