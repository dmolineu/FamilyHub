import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import { useFamilyMembers } from "@/api";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MemberMultiSelect } from "@/components/ui/member-multi-select";
import {
  type ChoreCadence,
  cadenceTakesAGap,
  DAYS_OF_WEEK,
  type DayOfWeek,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  type ChoreFormData,
  type ChoreFormInput,
  choreFormSchema,
} from "@/lib/validations";

// Sunday first to match the board's week.
const DAY_CHIPS: ReadonlyArray<{
  value: DayOfWeek;
  label: string;
  short: string;
}> = [
  { value: "SUNDAY", label: "Sunday", short: "Su" },
  { value: "MONDAY", label: "Monday", short: "Mo" },
  { value: "TUESDAY", label: "Tuesday", short: "Tu" },
  { value: "WEDNESDAY", label: "Wednesday", short: "We" },
  { value: "THURSDAY", label: "Thursday", short: "Th" },
  { value: "FRIDAY", label: "Friday", short: "Fr" },
  { value: "SATURDAY", label: "Saturday", short: "Sa" },
];

/** Quick picks for a chore's icon; any emoji can be typed instead. */
const ICON_CHOICES = [
  "🧹",
  "🧺",
  "👕",
  "🛁",
  "🗑️",
  "🍽️",
  "🛏️",
  "🦷",
  "🐶",
  "📚",
  "🌱",
  "☕",
  "⭐",
] as const;

interface ChoreFormProps {
  defaultValues?: Partial<ChoreFormInput>;
  onSubmit: (data: ChoreFormData) => void;
  onCancel: () => void;
  isPending?: boolean;
  hideCancelButton?: boolean;
}

export function ChoreForm({
  defaultValues,
  onSubmit,
  onCancel,
  isPending = false,
  hideCancelButton = false,
}: ChoreFormProps) {
  const familyMembers = useFamilyMembers();
  const defaultTitle = defaultValues?.title;
  // Keyed on content, not array identity: a parent re-rendering with an
  // equivalent defaults literal must not reset what the user has typed.
  const defaultAssigneeKey = defaultValues?.assignedToMemberIds?.join("|");
  const defaultCadence = defaultValues?.cadence;
  const defaultDaysKey = defaultValues?.daysOfWeek?.join("|");
  const defaultPoints =
    defaultValues?.points === undefined || defaultValues?.points === null
      ? ""
      : String(defaultValues.points);
  const defaultGap =
    defaultValues?.repeatEveryDays === undefined ||
    defaultValues?.repeatEveryDays === null
      ? ""
      : String(defaultValues.repeatEveryDays);
  const defaultTime = defaultValues?.timeOfDay ?? "";
  const defaultIcon = defaultValues?.icon ?? "";
  const titleRef = useRef<HTMLInputElement | null>(null);

  const initialValues = useMemo(
    (): Partial<ChoreFormInput> => ({
      title: defaultTitle ?? "",
      // Nobody preselected: the chore is for anyone until members are tapped.
      assignedToMemberIds: defaultAssigneeKey
        ? defaultAssigneeKey.split("|")
        : [],
      cadence: defaultCadence ?? "DAILY",
      daysOfWeek: defaultDaysKey
        ? (defaultDaysKey.split("|") as DayOfWeek[])
        : [],
      points: defaultPoints,
      repeatEveryDays: defaultGap,
      timeOfDay: defaultTime,
      icon: defaultIcon,
    }),
    [
      defaultTitle,
      defaultAssigneeKey,
      defaultCadence,
      defaultDaysKey,
      defaultPoints,
      defaultGap,
      defaultTime,
      defaultIcon,
    ],
  );

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<ChoreFormInput, undefined, ChoreFormData>({
    resolver: zodResolver(choreFormSchema),
    defaultValues: initialValues,
  });

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  // The form opens from a "+" button; focusing the name lets typing start at once.
  // Done here rather than with autoFocus so the containing sheet, which only
  // focuses itself when no child holds focus, leaves it alone.
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const assignedToMemberIds = watch("assignedToMemberIds") ?? [];
  const cadence = watch("cadence") ?? "DAILY";
  const daysOfWeek = watch("daysOfWeek") ?? [];
  const icon = watch("icon") ?? "";

  const toggleDay = (day: DayOfWeek) => {
    const next = daysOfWeek.includes(day)
      ? daysOfWeek.filter((d) => d !== day)
      : DAYS_OF_WEEK.filter((d) => d === day || daysOfWeek.includes(d));
    setValue("daysOfWeek", next, { shouldDirty: true, shouldValidate: true });
  };

  const { ref: titleRegisterRef, ...titleRegister } = register("title");

  const handleFormSubmit = (data: ChoreFormData) => {
    if (isPending) return;
    onSubmit(data);
  };

  const cadenceOptions: Array<{ value: ChoreCadence; label: string }> = [
    { value: "DAILY", label: "Daily" },
    { value: "WEEKLY", label: "Weekly" },
    { value: "MONTHLY", label: "Monthly" },
    { value: "EVERY_N_DAYS", label: "Every few days" },
    { value: "AFTER_DONE", label: "After it's done" },
    { value: "ONCE", label: "One time" },
  ];

  return (
    <form
      id="chore-form"
      onSubmit={handleSubmit(handleFormSubmit)}
      className="space-y-5"
    >
      <div className="space-y-2">
        <Label htmlFor="chore-title">Chore Name</Label>
        <Input
          id="chore-title"
          {...titleRegister}
          ref={(element) => {
            titleRegisterRef(element);
            titleRef.current = element;
          }}
          placeholder="What needs doing?"
          className={cn("bg-input", errors.title && "border-destructive")}
          aria-invalid={!!errors.title}
        />
        <FormError message={errors.title?.message} />
      </div>

      <div className="space-y-2">
        <Label>Assign To</Label>
        <MemberMultiSelect
          members={familyMembers}
          value={assignedToMemberIds}
          onChange={(memberIds) =>
            setValue("assignedToMemberIds", memberIds, {
              shouldDirty: true,
              shouldValidate: true,
            })
          }
        />
        <p className="text-xs text-muted-foreground">
          Pick several to give each person their own copy, or leave it for
          anyone.
        </p>
        <FormError message={errors.assignedToMemberIds?.message} />
      </div>

      <div className="space-y-2">
        <Label>Repeats</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {cadenceOptions.map((option) => (
            <Button
              key={option.value}
              type="button"
              variant={cadence === option.value ? "default" : "outline"}
              aria-pressed={cadence === option.value}
              onClick={() => {
                setValue("cadence", option.value, {
                  shouldDirty: true,
                  shouldValidate: true,
                });
                // Pinned days only make sense for weekly chores.
                if (option.value !== "WEEKLY") {
                  setValue("daysOfWeek", [], { shouldDirty: true });
                }
                if (!cadenceTakesAGap(option.value)) {
                  setValue("repeatEveryDays", "", { shouldDirty: true });
                }
              }}
              className="min-w-0"
            >
              {option.label}
            </Button>
          ))}
        </div>
        <FormError message={errors.cadence?.message} />
        {cadence === "EVERY_N_DAYS" && (
          <div className="space-y-1 pt-2">
            <Label htmlFor="chore-gap" className="text-xs font-normal">
              Days apart
            </Label>
            <Input
              id="chore-gap"
              type="text"
              inputMode="numeric"
              maxLength={2}
              placeholder="2"
              {...register("repeatEveryDays")}
              className={cn(
                "w-24 bg-input",
                errors.repeatEveryDays && "border-destructive",
              )}
              aria-invalid={!!errors.repeatEveryDays}
            />
            <p className="text-xs text-muted-foreground">
              Counted from the day it starts and kept even when a day is missed:
              2 is every other day.
            </p>
            <FormError message={errors.repeatEveryDays?.message} />
          </div>
        )}
        {cadence === "ONCE" && (
          <p className="pt-2 text-xs text-muted-foreground">
            Stays on today's chores until it's done, then it's gone.
          </p>
        )}
        {cadence === "AFTER_DONE" && (
          <div className="space-y-1 pt-2">
            <Label htmlFor="chore-gap" className="text-xs font-normal">
              Days until it's due again
            </Label>
            <Input
              id="chore-gap"
              type="text"
              inputMode="numeric"
              maxLength={2}
              placeholder="2"
              {...register("repeatEveryDays")}
              className={cn(
                "w-24 bg-input",
                errors.repeatEveryDays && "border-destructive",
              )}
              aria-invalid={!!errors.repeatEveryDays}
            />
            <p className="text-xs text-muted-foreground">
              Counted from the day it's done, like a shower every 2 days.
            </p>
            <FormError message={errors.repeatEveryDays?.message} />
          </div>
        )}
        {cadence === "WEEKLY" && (
          <fieldset className="m-0 border-0 p-0 pt-2">
            <legend className="mb-2 text-xs text-muted-foreground">
              Days of the week (leave empty for any day)
            </legend>
            <div className="flex flex-wrap gap-2">
              {DAY_CHIPS.map((day) => {
                const pressed = daysOfWeek.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    aria-label={day.label}
                    aria-pressed={pressed}
                    onClick={() => toggleDay(day.value)}
                    className={cn(
                      "flex h-11 w-11 items-center justify-center rounded-full text-sm font-semibold transition-all",
                      pressed
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:opacity-80",
                    )}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="chore-time">Time of day (optional)</Label>
        <Input
          id="chore-time"
          type="time"
          {...register("timeOfDay")}
          className={cn(
            "w-36 bg-input",
            errors.timeOfDay && "border-destructive",
          )}
          aria-invalid={!!errors.timeOfDay}
        />
        <p className="text-xs text-muted-foreground">
          Puts it under Morning, Afternoon or Evening on the board.
        </p>
        <FormError message={errors.timeOfDay?.message} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="chore-icon">Icon (optional)</Label>
        <div className="flex flex-wrap items-center gap-2">
          {ICON_CHOICES.map((choice) => {
            const pressed = icon === choice;
            return (
              <button
                key={choice}
                type="button"
                aria-label={`Icon ${choice}`}
                aria-pressed={pressed}
                onClick={() =>
                  setValue("icon", pressed ? "" : choice, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-full text-xl transition-all",
                  pressed ? "bg-primary/20 ring-2 ring-primary" : "bg-muted",
                )}
              >
                {choice}
              </button>
            );
          })}
          <Input
            id="chore-icon"
            {...register("icon")}
            placeholder="or type one"
            maxLength={16}
            className={cn("w-28 bg-input", errors.icon && "border-destructive")}
            aria-invalid={!!errors.icon}
          />
        </div>
        <FormError message={errors.icon?.message} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="chore-points">Points</Label>
        <Input
          id="chore-points"
          // Text with a numeric keypad, not type="number": no spinner arrows on
          // the wall, and the value stays a string until the schema coerces it.
          type="text"
          inputMode="numeric"
          maxLength={3}
          placeholder="1 to 100"
          {...register("points")}
          className={cn("w-32 bg-input", errors.points && "border-destructive")}
          aria-invalid={!!errors.points}
          aria-describedby="chore-points-hint"
        />
        <p id="chore-points-hint" className="text-xs text-muted-foreground">
          What finishing it is worth. A kid's points count once a parent
          approves.
        </p>
        <FormError message={errors.points?.message} />
      </div>

      <div className="flex gap-3 pt-3">
        {!hideCancelButton && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="flex-1 bg-transparent"
            disabled={isPending}
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          className="flex-1 bg-primary hover:bg-primary/90"
          disabled={isPending}
        >
          {isPending ? "Saving..." : "Save Chore"}
        </Button>
      </div>
    </form>
  );
}

export type { ChoreFormProps };
