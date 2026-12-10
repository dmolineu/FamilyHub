import { Pencil, Plus, Trash2 } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import {
  useBirthdayContacts,
  useRemoveBirthdayContact,
  useSaveBirthdayContact,
} from "@/api/hooks/use-birthday-contacts";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BirthdayContact, FamilyColor } from "@/lib/types";

// The picture chooser loads the family's character packs; only fetched when opened.
const AvatarPicker = lazy(() =>
  import("@/components/settings/avatar-picker").then((m) => ({
    default: m.AvatarPicker,
  })),
);

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Days in each month; February allows the 29th (the server checks it against a year). */
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Contacts have no colour of their own; their initial sits on this one. */
const CONTACT_COLOR: FamilyColor = "purple";

interface Draft {
  id?: string;
  name: string;
  month: string;
  day: string;
  year: string;
  avatarUrl: string | null;
}

const EMPTY: Draft = {
  name: "",
  month: "",
  day: "",
  year: "",
  avatarUrl: null,
};

function draftOf(contact: BirthdayContact): Draft {
  return {
    id: contact.id,
    name: contact.name,
    month: String(contact.birthday.month),
    day: String(contact.birthday.day),
    year: contact.birthday.year ? String(contact.birthday.year) : "",
    avatarUrl: contact.avatarUrl,
  };
}

/** "March 14, 1950", or "March 14" without a year. */
function dateLabel(contact: BirthdayContact): string {
  const { month, day, year } = contact.birthday;
  const monthDay = `${MONTHS[month - 1]} ${day}`;
  return year ? `${monthDay}, ${year}` : monthDay;
}

interface BirthdayContactsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Opens straight on the form for a new birthday rather than on the list. */
  startAdding?: boolean;
}

/**
 * Relatives' and friends' birthdays (user, 2026-12-10): a list A to Z, and a form to add
 * or change one: a name, the month and day, the year if known, and a picture if wanted.
 * Anyone may change them, so it asks no parent PIN; family members' own birthdays stay
 * in their profiles. Opened from the home birthdays card and the calendar's Add Event.
 */
export function BirthdayContactsDialog({
  open,
  onOpenChange,
  startAdding = false,
}: BirthdayContactsDialogProps) {
  const contacts = useBirthdayContacts();
  const save = useSaveBirthdayContact();
  const remove = useRemoveBirthdayContact();
  const [draft, setDraft] = useState<Draft | null>(
    startAdding ? { ...EMPTY } : null,
  );
  const [choosingPicture, setChoosingPicture] = useState(false);
  const [confirming, setConfirming] = useState<BirthdayContact | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setDraft(startAdding ? { ...EMPTY } : null);
    setChoosingPicture(false);
    setConfirming(null);
    setError(null);
    onOpenChange(false);
  };

  const edit = (next: Draft | null) => {
    setError(null);
    setDraft(next);
  };

  const submit = async () => {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name || !draft.month || !draft.day) {
      setError("Type a name and choose the month and day.");
      return;
    }
    const year = draft.year.trim();
    if (year && !/^\d{4}$/.test(year)) {
      setError("A year has four digits, like 1972.");
      return;
    }
    setError(null);
    try {
      await save.mutateAsync({
        id: draft.id,
        request: {
          name,
          birthday: {
            month: Number(draft.month),
            day: Number(draft.day),
            year: year ? Number(year) : null,
          },
          avatarUrl: draft.avatarUrl,
        },
      });
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That birthday wasn't saved.");
    }
  };

  const confirmRemove = async () => {
    if (!confirming) return;
    try {
      await remove.mutateAsync(confirming.id);
      setConfirming(null);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "That birthday wasn't removed.",
      );
    }
  };

  const title = draft
    ? draft.id
      ? `Change ${draft.name || "birthday"}`
      : "Add a birthday"
    : "Birthdays";
  const days = draft?.month ? DAYS_IN_MONTH[Number(draft.month) - 1] : 31;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent>
        <DialogHeader onClose={close}>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Relatives and friends. Family members' birthdays are set in their
            own profiles.
          </DialogDescription>
        </DialogHeader>

        {draft && choosingPicture ? (
          <Suspense fallback={<p className="p-4">Loading…</p>}>
            <AvatarPicker
              member={{
                id: draft.id ?? "new",
                name: draft.name || "Birthday",
                color: CONTACT_COLOR,
                avatarUrl: draft.avatarUrl ?? undefined,
              }}
              onChoose={(avatarUrl) => {
                setDraft({ ...draft, avatarUrl });
                setChoosingPicture(false);
              }}
              onBack={() => setChoosingPicture(false)}
            />
          </Suspense>
        ) : draft ? (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="contact-name">Name</Label>
              <Input
                id="contact-name"
                value={draft.name}
                maxLength={60}
                autoComplete="off"
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="min-w-36 flex-1 space-y-2">
                <Label htmlFor="contact-month">Month</Label>
                <select
                  id="contact-month"
                  value={draft.month}
                  onChange={(e) => {
                    const month = e.target.value;
                    const max = month ? DAYS_IN_MONTH[Number(month) - 1] : 31;
                    setDraft({
                      ...draft,
                      month,
                      day: Number(draft.day) > max ? "" : draft.day,
                    });
                  }}
                  className="h-11 w-full rounded-lg border border-input bg-background px-3 text-[15px]"
                >
                  <option value="">Month</option>
                  {MONTHS.map((name, index) => (
                    <option key={name} value={String(index + 1)}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-24 space-y-2">
                <Label htmlFor="contact-day">Day</Label>
                <select
                  id="contact-day"
                  value={draft.day}
                  onChange={(e) => setDraft({ ...draft, day: e.target.value })}
                  className="h-11 w-full rounded-lg border border-input bg-background px-3 text-[15px]"
                >
                  <option value="">Day</option>
                  {Array.from({ length: days }, (_, i) => String(i + 1)).map(
                    (day) => (
                      <option key={day} value={day}>
                        {day}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div className="w-36 space-y-2">
                <Label htmlFor="contact-year">Year (optional)</Label>
                <Input
                  id="contact-year"
                  inputMode="numeric"
                  maxLength={4}
                  value={draft.year}
                  onChange={(e) => setDraft({ ...draft, year: e.target.value })}
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <MemberAvatar
                name={draft.name || "?"}
                color={CONTACT_COLOR}
                avatarUrl={draft.avatarUrl}
                size="lg"
                className="h-12 w-12 text-base"
              />
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => setChoosingPicture(true)}
              >
                {draft.avatarUrl ? "Change picture" : "Add a picture"}
              </Button>
              {draft.avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => setDraft({ ...draft, avatarUrl: null })}
                >
                  No picture
                </Button>
              )}
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() =>
                  startAdding && !draft.id ? close() : edit(null)
                }
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="min-h-11"
                disabled={save.isPending}
              >
                {save.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {contacts.length === 0 ? (
              <p className="text-muted-foreground">
                No relatives or friends yet. Add a birthday and it shows on the
                screensaver, the home screen and the calendar.
              </p>
            ) : (
              <ul aria-label="Birthdays" className="divide-y divide-border">
                {contacts.map((contact) => (
                  <li key={contact.id} className="flex items-center gap-3 py-2">
                    <MemberAvatar
                      name={contact.name}
                      color={CONTACT_COLOR}
                      avatarUrl={contact.avatarUrl}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {contact.name}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {dateLabel(contact)}
                      </p>
                    </div>
                    {confirming?.id === contact.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-sm">
                          Remove {contact.name}'s birthday?
                        </span>
                        <Button
                          variant="destructive"
                          className="min-h-11"
                          disabled={remove.isPending}
                          onClick={() => void confirmRemove()}
                        >
                          Remove
                        </Button>
                        <Button
                          variant="outline"
                          className="min-h-11"
                          onClick={() => setConfirming(null)}
                        >
                          Keep
                        </Button>
                      </div>
                    ) : (
                      <>
                        <Button
                          variant="ghost"
                          size="icon-lg"
                          aria-label={`Edit ${contact.name}`}
                          onClick={() => edit(draftOf(contact))}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-lg"
                          aria-label={`Remove ${contact.name}`}
                          onClick={() => setConfirming(contact)}
                        >
                          <Trash2 />
                        </Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button className="min-h-11" onClick={() => edit({ ...EMPTY })}>
              <Plus />
              Add a birthday
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
