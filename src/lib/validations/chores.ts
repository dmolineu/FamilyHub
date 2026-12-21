import { z } from "zod";
import { cadenceTakesAGap } from "@/lib/types/chores";

const dayOfWeekSchema = z.enum([
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
]);

const POINTS_MESSAGE = "Give this chore 1 to 100 points";

const GAP_MESSAGE = "Choose 1 to 60 days";

export const choreFormSchema = z
  .object({
    title: z
      .string()
      .transform((value) => value.trim())
      .pipe(
        z
          .string()
          .min(1, "Chore name is required")
          .max(100, "Chore name must be 100 characters or less"),
      ),
    // Empty means the chore is for anyone; whoever completes it gets the credit.
    assignedToMemberIds: z.array(z.string().min(1)).default([]),
    cadence: z.enum(
      ["DAILY", "WEEKLY", "MONTHLY", "AFTER_DONE", "EVERY_N_DAYS", "ONCE"],
      {
        message: "Cadence is required",
      },
    ),
    // Only weekly chores can be pinned to days; anything else sends none.
    daysOfWeek: z.array(dayOfWeekSchema).default([]),
    // Required, with no default: a parent decides what each chore is worth.
    points: z.coerce
      .number({ message: POINTS_MESSAGE })
      .int(POINTS_MESSAGE)
      .min(1, POINTS_MESSAGE)
      .max(100, POINTS_MESSAGE),
    // AFTER_DONE and EVERY_N_DAYS only: typed as text, checked below once the cadence is known.
    repeatEveryDays: z.string().optional(),
    // "HH:mm" from a time input; empty for any time.
    timeOfDay: z
      .string()
      .regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time of day")
      .optional(),
    // One emoji (a family or skin-tone emoji runs to a few code units).
    icon: z
      .string()
      .transform((value) => value.trim())
      .pipe(z.string().max(16, "Pick one emoji"))
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (!cadenceTakesAGap(data.cadence)) return;
    const gap = Number(data.repeatEveryDays);
    if (
      !data.repeatEveryDays?.trim() ||
      !Number.isInteger(gap) ||
      gap < 1 ||
      gap > 60
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["repeatEveryDays"],
        message: GAP_MESSAGE,
      });
    }
  })
  .transform(({ repeatEveryDays, timeOfDay, icon, ...data }) => ({
    ...data,
    daysOfWeek: data.cadence === "WEEKLY" ? data.daysOfWeek : [],
    repeatEveryDays: cadenceTakesAGap(data.cadence)
      ? Number(repeatEveryDays)
      : undefined,
    timeOfDay: timeOfDay || undefined,
    icon: icon || undefined,
  }));

export type ChoreFormInput = z.input<typeof choreFormSchema>;
export type ChoreFormData = z.output<typeof choreFormSchema>;
