import { ChevronDown, ChevronRight, Users } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useFamilyMemberMap, useFamilyMembers } from "@/api";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { type PartOfDay, partOfDay } from "@/lib/chore-times";
import { memberColor } from "@/lib/member-color";
import type {
  ChoreAssigneeGroup as ChoreAssigneeGroupData,
  ChoreBoardItem,
  ChoreScope,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChoreRow } from "./chore-row";

interface ChoreAssigneeGroupProps {
  group: ChoreAssigneeGroupData;
  /** Forwarded to each row so a cadence the scope already implies is suppressed. */
  activeScope?: ChoreScope;
  /** Active profile member id for auto-crediting "Anyone" chores. */
  activeMemberId?: string | null;
  onEdit?: (chore: ChoreBoardItem) => void;
  onArchive?: (chore: ChoreBoardItem) => void;
  /** `completedByMemberId` is set when a chore for anyone was claimed by someone. */
  onComplete?: (chore: ChoreBoardItem, completedByMemberId?: string) => void;
  onUncomplete?: (chore: ChoreBoardItem) => void;
  /** Inside a person's column, which already names them: no header of its own. */
  hideHeader?: boolean;
  /**
   * Done chores to keep in view above the Done fold (a kid's chore waiting for a
   * parent, while Parent mode can decide on it).
   */
  keepInView?: (chore: ChoreBoardItem) => boolean;
  /** Something to show under a row, such as Approve and Not yet buttons. */
  renderAfterRow?: (chore: ChoreBoardItem) => ReactNode;
}

const ANYONE_HEADING_ID = "assignee-anyone";

const PARTS_IN_ORDER: readonly PartOfDay[] = [
  "Morning",
  "Afternoon",
  "Evening",
  "Any time",
];

/**
 * A person's chores by part of the day, in day order, keeping the board's order
 * within each part. Null when no chore has a time: the list then shows as before.
 */
function byPartOfDay(
  chores: ChoreBoardItem[],
): Array<{ part: PartOfDay; chores: ChoreBoardItem[] }> | null {
  if (!chores.some((chore) => chore.timeOfDay)) return null;
  return PARTS_IN_ORDER.map((part) => ({
    part,
    chores: chores.filter((chore) => partOfDay(chore.timeOfDay) === part),
  })).filter((section) => section.chores.length > 0);
}

/**
 * One member's chores for a scope, or the "Anyone" group (member null) that holds
 * unassigned chores. Rows in the Anyone group ask who did a chore before completing it.
 */
export function ChoreAssigneeGroup({
  group,
  activeScope,
  activeMemberId,
  onEdit,
  onArchive,
  onComplete,
  onUncomplete,
  hideHeader = false,
  keepInView,
  renderAfterRow,
}: ChoreAssigneeGroupProps) {
  const familyMembers = useFamilyMembers();
  const memberMap = useFamilyMemberMap();
  const [showDone, setShowDone] = useState(false);
  const member = group.member;
  const headingId = member ? `assignee-${member.id}` : ANYONE_HEADING_ID;
  const name = member ? member.name : "Anyone";
  const barColor = member ? memberColor(member.color).bg : "bg-primary";
  const progressPercent =
    group.summary.total === 0
      ? 0
      : Math.round((group.summary.completed / group.summary.total) * 100);

  // "Done by" only when the credit went to someone other than the assignee.
  const completedByName = (chore: ChoreBoardItem): string | null => {
    const by = chore.completedByMemberId;
    if (!by || by === chore.assignedToMemberId) return null;
    return memberMap.get(by)?.name ?? null;
  };

  const renderRow = (chore: ChoreBoardItem) => {
    const after = renderAfterRow?.(chore);
    const row = renderChoreRow(chore);
    return after ? (
      <div key={chore.templateId} className="space-y-1.5">
        {row}
        {after}
      </div>
    ) : (
      row
    );
  };

  const renderChoreRow = (chore: ChoreBoardItem) => (
    <ChoreRow
      key={chore.templateId}
      chore={chore}
      activeScope={activeScope}
      members={member ? undefined : familyMembers}
      activeMemberId={activeMemberId}
      completedByName={completedByName(chore)}
      onEdit={onEdit ? () => onEdit(chore) : undefined}
      onArchive={onArchive ? () => onArchive(chore) : undefined}
      onComplete={(completedByMemberId) =>
        onComplete?.(chore, completedByMemberId)
      }
      onUncomplete={() => onUncomplete?.(chore)}
    />
  );

  const remainingChores = group.chores.filter((c) => !c.completed);
  const keptChores = group.chores.filter((c) => c.completed && keepInView?.(c));
  const doneChores = group.chores.filter(
    (c) => c.completed && !keepInView?.(c),
  );
  const sections = byPartOfDay(remainingChores);

  const body = (
    <>
      {remainingChores.length > 0 &&
        (sections ? (
          <div className="space-y-4">
            {sections.map((section) => (
              // biome-ignore lint/a11y/useSemanticElements: a fieldset would read as a form
              <div
                key={section.part}
                role="group"
                aria-label={section.part}
                className="space-y-2"
              >
                <h4 className="text-xs font-semibold text-muted-foreground">
                  {section.part}
                </h4>
                {section.chores.map(renderRow)}
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2">{remainingChores.map(renderRow)}</div>
        ))}

      {keptChores.length > 0 && (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset would read as a form
        <div
          role="group"
          aria-label="Waiting for a parent"
          className={cn("space-y-2", remainingChores.length > 0 && "mt-3")}
        >
          <h4 className="text-xs font-semibold text-muted-foreground">
            Waiting for a parent
          </h4>
          {keptChores.map(renderRow)}
        </div>
      )}

      {doneChores.length > 0 && (
        <div
          className={cn(
            (remainingChores.length > 0 || keptChores.length > 0) && "mt-3",
          )}
        >
          <button
            type="button"
            aria-expanded={showDone}
            onClick={() => setShowDone((open) => !open)}
            className="flex min-h-10 w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
          >
            {showDone ? (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Done ({doneChores.length})</span>
          </button>
          {showDone && (
            <div className="mt-2 space-y-2">{doneChores.map(renderRow)}</div>
          )}
        </div>
      )}
    </>
  );

  if (hideHeader) return <div className="space-y-0">{body}</div>;

  return (
    <section aria-labelledby={headingId}>
      <header className="mb-3">
        <div className="flex items-center gap-3">
          {member ? (
            <MemberAvatar
              name={member.name}
              color={member.color}
              avatarUrl={memberMap.get(member.id)?.avatarUrl}
              hat={memberMap.get(member.id)?.hat}
              className="h-10 w-10 text-sm"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h3
                id={headingId}
                className="truncate text-base font-semibold text-foreground"
              >
                {name}
              </h3>
              {group.summary.total > 0 && (
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    remainingChores.length > 0
                      ? "bg-primary/15 text-primary"
                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                  )}
                >
                  {remainingChores.length > 0
                    ? `${remainingChores.length} left`
                    : "All done!"}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-muted-foreground">
              {group.summary.completed} of {group.summary.total} done
            </p>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label={`${name} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className={cn("h-full rounded-full transition-[width]", barColor)}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>
      {body}
    </section>
  );
}
