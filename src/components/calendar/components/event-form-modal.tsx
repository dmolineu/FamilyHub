import { lazy, Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useIsMobile } from "@/hooks";
import { parseRRule } from "@/lib/recurrence-utils";
import { format12hTo24h, formatLocalDate } from "@/lib/time-utils";
import type { CalendarEvent } from "@/lib/types";
import type { EventFormData } from "@/lib/validations";
import { MobileEventSheet } from "./mobile-event-sheet";

// The form (with its time and repeat pickers) loads when an event is first added or
// edited, not with the app: the entry chunk has a size budget, and most visits only look.
const EventForm = lazy(() =>
  import("./event-form").then((m) => ({ default: m.EventForm })),
);

function FormLoading() {
  return <p className="p-4 text-sm text-muted-foreground">Loading…</p>;
}

interface EventFormModalProps {
  mode: "add" | "edit";
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: EventFormData) => void;
  isPending?: boolean;
  defaultValues?: Partial<EventFormData>;
  /** For edit mode: the event to pre-populate the form with */
  event?: CalendarEvent;
  showRecurrencePicker?: boolean;
}

/**
 * Transform a CalendarEvent to EventFormData for the form
 * Handles date formatting and time conversion (12h -> 24h)
 */
function eventToFormData(event: CalendarEvent): Partial<EventFormData> {
  const base: Partial<EventFormData> = {
    title: event.title,
    date: formatLocalDate(event.date),
    endDate: event.endDate ? formatLocalDate(event.endDate) : undefined,
    startTime: format12hTo24h(event.startTime),
    endTime: format12hTo24h(event.endTime),
    memberId: event.memberId,
    memberIds: event.memberIds,
    location: event.location ?? undefined,
    description: event.description ?? undefined,
    isAllDay: event.isAllDay,
  };

  if (event.recurrenceRule) {
    const recurrence = parseRRule(event.recurrenceRule);
    base.recurrenceFrequency = recurrence.frequency;
    base.recurrenceInterval = recurrence.interval;
    base.recurrenceWeeklyDays = recurrence.weeklyDays;
    base.recurrenceMonthDay = recurrence.monthDay;
    base.recurrenceEndDate = recurrence.endDate;
  }

  return base;
}

// Only fetched when someone switches to adding a birthday.
const BirthdayContactsDialog = lazy(() =>
  import("@/components/shared/birthday-contacts-dialog").then((m) => ({
    default: m.BirthdayContactsDialog,
  })),
);

/**
 * "Add a birthday instead": a birthday is not an event (it repeats on its own and
 * shows on the screensaver and home), so adding one switches to the birthdays form.
 */
function AddBirthdayInstead({ onSwitch }: { onSwitch: () => void }) {
  return (
    <Button
      type="button"
      variant="link"
      className="h-auto min-h-11 px-0"
      onClick={onSwitch}
    >
      Add a birthday instead
    </Button>
  );
}

function EventFormModal({
  mode,
  isOpen,
  onClose,
  onSubmit,
  isPending = false,
  defaultValues,
  event,
  showRecurrencePicker,
}: EventFormModalProps) {
  const isMobile = useIsMobile();
  const title = mode === "add" ? "Add Event" : "Edit Event";
  const [addingBirthday, setAddingBirthday] = useState(false);
  const switchToBirthday = () => {
    setAddingBirthday(true);
    onClose();
  };
  const birthdayLink =
    mode === "add" ? <AddBirthdayInstead onSwitch={switchToBirthday} /> : null;
  const birthdayDialog = addingBirthday ? (
    <Suspense fallback={null}>
      <BirthdayContactsDialog
        open
        startAdding
        onOpenChange={(open) => !open && setAddingBirthday(false)}
      />
    </Suspense>
  ) : null;

  // For edit mode, convert the event to form data
  const formDefaultValues = event ? eventToFormData(event) : defaultValues;

  if (isMobile) {
    return (
      <>
        <MobileEventSheet isOpen={isOpen} onClose={onClose} title={title}>
          {birthdayLink}
          <Suspense fallback={<FormLoading />}>
            <EventForm
              mode={mode}
              defaultValues={formDefaultValues}
              onSubmit={onSubmit}
              onCancel={onClose}
              isPending={isPending}
              showRecurrencePicker={showRecurrencePicker}
              hideCancelButton
            />
          </Suspense>
        </MobileEventSheet>
        {birthdayDialog}
      </>
    );
  }

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        {/* Height is bounded and scrolled by DialogContent itself, so the form
          stays reachable once "Add details" expands past a short viewport. */}
        <DialogContent aria-describedby={undefined}>
          <DialogHeader onClose={onClose}>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          {birthdayLink}
          <Suspense fallback={<FormLoading />}>
            <EventForm
              mode={mode}
              defaultValues={formDefaultValues}
              onSubmit={onSubmit}
              onCancel={onClose}
              isPending={isPending}
              showRecurrencePicker={showRecurrencePicker}
            />
          </Suspense>
        </DialogContent>
      </Dialog>
      {birthdayDialog}
    </>
  );
}

export type { EventFormModalProps };
export { EventFormModal };
