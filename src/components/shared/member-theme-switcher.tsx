import { useFamilyMembers } from "@/api";
import { type AlertItem, useAlerts } from "@/api/hooks/use-alerts";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { useShowMemberTheme } from "@/hooks/use-member-theme";
import type { FamilyMember } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useThemeStore } from "@/stores/theme-store";

/** Faces in the header row, and so in the family button. */
const MAX_FACES = 6;
/**
 * The family button's pill: twice a face's width (64 px) and its height (32 px),
 * less 2 px of padding each side. Its faces sit in one overlapping row.
 */
const OVAL_INNER_PX = 60;
const OVAL_FACE_PX = 20;

/**
 * How far each face after the first tucks under the one before, so the whole
 * row fits the pill: none while they fit side by side (user, 2026-12-11: a
 * 2x2 grid hid the bottom two and the fifth face).
 */
function faceOverlapPx(count: number): number {
  if (count < 2) return 0;
  const spare = OVAL_INNER_PX - count * OVAL_FACE_PX;
  return spare >= 0 ? 0 : Math.ceil(-spare / (count - 1));
}

/**
 * A person's notification total for the badge on their face: each chore they
 * have left counts one, and every other alert in their list counts one, as the
 * bell lists them (user, 2026-12-13: the badge was chores only).
 */
export function notificationTotal(alerts: readonly AlertItem[]): number {
  return alerts.reduce(
    (sum, a) => sum + (a.kind === "REMAINING_CHORES" ? a.count : 1),
    0,
  );
}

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
  const faces = members.slice(0, MAX_FACES);
  const overlap = faceOverlapPx(faces.length);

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
        className="flex h-11 w-20 items-center justify-center rounded-full transition-opacity hover:opacity-80"
      >
        <span
          aria-hidden="true"
          data-family-oval
          className={cn(
            "flex h-8 w-16 items-center justify-center overflow-hidden rounded-full bg-muted px-0.5",
            personId === null &&
              "ring-2 ring-primary ring-offset-2 ring-offset-card",
          )}
        >
          {faces.map((member, index) => (
            <span
              key={member.id}
              data-family-face
              className="relative shrink-0 rounded-full ring-1 ring-card"
              style={
                index > 0 && overlap > 0
                  ? { marginLeft: `-${overlap}px` }
                  : undefined
              }
            >
              <MemberAvatar
                name={member.name}
                color={member.color}
                avatarUrl={member.avatarUrl}
                className="h-5 w-5 text-[9px] font-normal"
              />
            </span>
          ))}
        </span>
      </button>
      {faces.map((member) => (
        <MemberFace
          key={member.id}
          member={member}
          active={member.id === personId}
          onShow={() => void show(member)}
        />
      ))}
    </fieldset>
  );
}

/**
 * One person's face button, with a red badge holding their notification total.
 * It reads the same per-person alert list the bell shows once this face is
 * tapped, so the two share one cached query.
 */
function MemberFace({
  member,
  active,
  onShow,
}: {
  member: FamilyMember;
  active: boolean;
  onShow: () => void;
}) {
  const { data } = useAlerts(member.id);
  const total = notificationTotal(data?.alerts ?? []);
  return (
    <button
      type="button"
      title={
        total > 0 ? `${member.name} (${total} notifications)` : member.name
      }
      aria-label={`Show ${member.name}'s theme`}
      aria-pressed={active}
      onClick={onShow}
      className="relative flex h-11 w-11 items-center justify-center rounded-full transition-opacity hover:opacity-80"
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
      {total > 0 && (
        <span
          data-testid={`avatar-alerts-pip-${member.id}`}
          className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-1 ring-card"
        >
          {total > 9 ? "9+" : total}
        </span>
      )}
    </button>
  );
}
