import type { MealSlot } from "@/lib/types";

interface FilledSlotLabelInput {
  mealType: MealSlot["mealType"];
  dayLabel?: string;
  draftTitle: string | null;
  primaryTitle: string | null;
  firstExtraTitle: string | null;
}

interface EmptySlotLabelInput {
  mealType: MealSlot["mealType"];
  dayLabel?: string;
  hasPendingRecipe: boolean;
}

function dayContext(dayLabel?: string) {
  return dayLabel ? `, ${dayLabel}` : "";
}

export function filledSlotLabel({
  mealType,
  dayLabel,
  draftTitle,
  primaryTitle,
  firstExtraTitle,
}: FilledSlotLabelInput): string {
  const context = dayContext(dayLabel);
  if (draftTitle !== null) {
    return `Draft ${mealType}${context}: ${draftTitle}`;
  }
  if (primaryTitle !== null) {
    return `Open ${mealType}${context}: ${primaryTitle}`;
  }
  if (firstExtraTitle) {
    return `Open ${mealType}${context}: extras - ${firstExtraTitle}`;
  }
  return `Open ${mealType}${context}: extras`;
}

export function emptySlotLabel({
  mealType,
  dayLabel,
  hasPendingRecipe,
}: EmptySlotLabelInput): string {
  const context = dayContext(dayLabel);
  return hasPendingRecipe
    ? `Add recipe to ${mealType}${context}`
    : `Add ${mealType} meal${context}`;
}

function formatTrimmedNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/**
 * Formats a concise badge when a planned meal is scaled relative to its original
 * recipe servings, e.g. "Scaled 1.5× (6 of 4 servings)". Returns null when unscaled.
 */
export function formatMealScaleBadge(
  scale?: number | null,
  servings?: number | null,
): string | null {
  if (!scale || scale <= 0 || Math.abs(scale - 1) <= 0.01) {
    return null;
  }
  const scaleLabel = `${formatTrimmedNumber(scale)}×`;
  if (servings && servings > 0) {
    const target = Math.round(servings * scale);
    return `Scaled ${scaleLabel} (${target} of ${formatTrimmedNumber(servings)} servings)`;
  }
  return `Scaled ${scaleLabel}`;
}
