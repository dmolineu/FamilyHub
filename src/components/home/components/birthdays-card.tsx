import { Cake, PartyPopper } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useFamilyData, useFamilyMembers } from "@/api";
import { useBirthdayContacts } from "@/api/hooks/use-birthday-contacts";
import { Button } from "@/components/ui/button";
import {
  countdownLabel,
  todayInZone,
  upcomingBirthdays,
} from "@/lib/birthdays";
import { cn } from "@/lib/utils";

// The birthdays editor is only fetched when someone opens it.
const BirthdayContactsDialog = lazy(() =>
  import("@/components/shared/birthday-contacts-dialog").then((m) => ({
    default: m.BirthdayContactsDialog,
  })),
);

/** How far ahead Home looks for birthdays. */
const WINDOW_DAYS = 30;

/**
 * Home's birthday corner: a greeting for anyone whose birthday is today, then the
 * birthdays in the next 30 days with a countdown, computed in the family's zone.
 * Relatives' and friends' birthdays (birthday contacts) count the same as members'.
 * It always offers "Add a birthday" and "All birthdays", which anyone may use (no PIN);
 * with no birthday near, those two buttons are all it shows.
 */
export function BirthdaysCard({ className }: { className?: string }) {
  const members = useFamilyMembers();
  const contacts = useBirthdayContacts();
  const [editor, setEditor] = useState<"list" | "add" | null>(null);
  const timeZone =
    useFamilyData()?.timezone ||
    Intl.DateTimeFormat().resolvedOptions().timeZone;
  const upcoming = upcomingBirthdays(
    [...members, ...contacts],
    todayInZone(new Date(), timeZone),
    WINDOW_DAYS,
  );

  const today = upcoming.filter((b) => b.daysUntil === 0);
  const later = upcoming.filter((b) => b.daysUntil > 0);

  return (
    <section
      aria-label="Birthdays"
      className={cn("rounded-xl border border-border bg-card p-4", className)}
    >
      {today.map(({ member, turning }) => (
        <div
          key={member.id}
          className="mb-3 flex items-center gap-3 rounded-lg bg-primary/10 p-3 motion-safe:animate-home-breathing-pulse last:mb-0"
        >
          <PartyPopper className="h-6 w-6 shrink-0 text-primary" />
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Happy birthday, {member.name}!
            </h3>
            {turning ? (
              <p className="text-sm text-muted-foreground">
                {member.name} turns {turning} today
              </p>
            ) : null}
          </div>
        </div>
      ))}
      {later.length > 0 && (
        <>
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <Cake className="h-4 w-4" />
            Coming up
          </p>
          <ul className="space-y-1">
            {later.map(({ member, daysUntil, turning }) => (
              <li
                key={member.id}
                className="flex items-baseline justify-between gap-3 text-sm"
              >
                <span className="font-medium text-foreground">
                  {turning ? `${member.name} turns ${turning}` : member.name}
                  <span className="sr-only"> · </span>
                </span>
                <span className="text-muted-foreground">
                  {countdownLabel(daysUntil)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div
        className={cn(
          "flex flex-wrap gap-2",
          upcoming.length > 0 && "mt-3 border-t border-border pt-3",
        )}
      >
        <Button
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={() => setEditor("add")}
        >
          Add a birthday
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11"
          onClick={() => setEditor("list")}
        >
          All birthdays
        </Button>
      </div>
      {editor && (
        <Suspense fallback={null}>
          <BirthdayContactsDialog
            key={editor}
            open
            startAdding={editor === "add"}
            onOpenChange={(open) => !open && setEditor(null)}
          />
        </Suspense>
      )}
    </section>
  );
}
