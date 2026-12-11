import { useFamilyMembers } from "@/api";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { useShowMemberTheme } from "@/hooks/use-member-theme";
import { cn } from "@/lib/utils";
import { useThemeStore } from "@/stores/theme-store";

/** Faces drawn in the family button: a 2x2 cluster stays legible at 32 px. */
const FAMILY_FACES = 4;

/**
 * The family's faces in the header. Tapping one shows that person's own theme
 * on this screen (someone without one brings back the screen's own look) until
 * the screen goes untouched for the family's revert time, or another tap or a
 * new screen look changes it. Only this screen changes; the person showing is
 * ringed. Each face is a full 44 px target for fingers at the wall.
 *
 * The family button, first in the row, clears the person: the screen's own
 * look comes back, as after the revert time. It clears `person` rather than
 * restyling anything itself, so any view that follows the person shown (its
 * look today; their own chores or points later) goes back to the whole
 * family with it. It is ringed whenever nobody's look is showing.
 */
export function MemberThemeSwitcher({ className }: { className?: string }) {
  const members = useFamilyMembers();
  const personId = useThemeStore((s) => s.person?.memberId ?? null);
  const show = useShowMemberTheme();

  if (members.length === 0) return null;

  return (
    <fieldset
      aria-label="Show someone's theme"
      className={cn("m-0 flex shrink-0 items-center border-0 p-0", className)}
    >
      <button
        type="button"
        title="Everyone"
        aria-label="Show the family's theme"
        aria-pressed={personId === null}
        onClick={() => useThemeStore.getState().showPerson(null)}
        className="flex h-11 w-11 items-center justify-center rounded-full transition-opacity hover:opacity-80"
      >
        <span
          aria-hidden="true"
          className={cn(
            "grid h-8 w-8 grid-cols-2 place-items-center overflow-hidden rounded-full bg-muted",
            personId === null &&
              "ring-2 ring-primary ring-offset-2 ring-offset-card",
          )}
        >
          {members.slice(0, FAMILY_FACES).map((member) => (
            <span key={member.id} data-family-face>
              <MemberAvatar
                name={member.name}
                color={member.color}
                avatarUrl={member.avatarUrl}
                className="h-4 w-4 text-[7px] font-normal"
              />
            </span>
          ))}
        </span>
      </button>
      {members.slice(0, 6).map((member) => {
        const active = member.id === personId;
        return (
          <button
            key={member.id}
            type="button"
            title={member.name}
            aria-label={`Show ${member.name}'s theme`}
            aria-pressed={active}
            onClick={() => void show(member)}
            className="flex h-11 w-11 items-center justify-center rounded-full transition-opacity hover:opacity-80"
          >
            <MemberAvatar
              name={member.name}
              color={member.color}
              avatarUrl={member.avatarUrl}
              hat={member.hat}
              className={cn(
                "h-8 w-8 text-sm font-normal",
                active && "ring-2 ring-primary ring-offset-2 ring-offset-card",
              )}
            />
          </button>
        );
      })}
    </fieldset>
  );
}
