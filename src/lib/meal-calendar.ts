import type { MealBoard, MealType } from "@/lib/types";

/** Dinner names the day best; otherwise the first meal planned that day. */
const MEAL_ORDER: readonly MealType[] = ["dinner", "lunch", "breakfast"];

/**
 * The meal to show on each calendar day (by "yyyy-mm-dd"), from the meal weeks
 * that cover the calendar's range. Weeks still loading are skipped; a day with
 * nothing planned has no entry.
 */
export function mealByDate(
  boards: ReadonlyArray<MealBoard | undefined>,
): Map<string, string> {
  const meals = new Map<string, string>();
  for (const board of boards) {
    if (!board) continue;
    for (const day of board.days) {
      for (const mealType of MEAL_ORDER) {
        const title = day.slots.find((slot) => slot.mealType === mealType)
          ?.primary?.title;
        if (title) {
          meals.set(day.date, title);
          break;
        }
      }
    }
  }
  return meals;
}
