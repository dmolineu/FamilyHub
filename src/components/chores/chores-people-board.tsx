import { ChevronDown, ChevronRight, Plus, Sparkles, Users } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { useChorePoints, useFamilyMemberMap, useRewardShop } from "@/api";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { Button } from "@/components/ui/button";
import { memberColor } from "@/lib/member-color";
import type {
  ChoreAssigneeGroup as ChoreAssigneeGroupData,
  ChoreBoardItem,
  ChoreScopeBoard,
  ChoresBoard,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChoreAssigneeGroup } from "./chore-assignee-group";
import { type ChoreLane, nextRewardFor } from "./chore-lanes";

/** What Parent mode adds to the board; absent while it is off. */
export interface ChoresParentTools {
  /** Gives (or, below zero, takes away) points by hand. */
  onGive: (memberId: string, points: number) => void;
  /** Opens a new chore for the person (null: anyone), as a one-time job or not. */
  onAdd: (memberId: string | null, oneTime: boolean) => void;
  /** The waiting completion behind a kid's ticked chore, when there is one. */
  completionFor: (chore: ChoreBoardItem) => string | undefined;
  onDecide: (completionId: string, approve: boolean) => void;
  /** A points change or a decision is on its way. */
  busy: boolean;
}

/** Quick amounts on each column in Parent mode; anything else goes through Rewards. */
const QUICK_POINTS: ReadonlyArray<number> = [1, 5, -1];

interface ChoresPeopleBoardProps {
  board: ChoresBoard;
  lanes: ChoreLane[];
  isMobile: boolean;
  /** At wall size the columns fill the screen's height and scroll inside. */
  fillHeight?: boolean;
  activeMemberId: string | null;
  onEdit?: (scope: ChoreScopeBoard, chore: ChoreBoardItem) => void;
  onArchive?: (scope: ChoreScopeBoard, chore: ChoreBoardItem) => void;
  onComplete: (
    scope: ChoreScopeBoard,
    chore: ChoreBoardItem,
    completedByMemberId?: string,
  ) => void;
  onUncomplete: (scope: ChoreScopeBoard, chore: ChoreBoardItem) => void;
  onOpenRewards?: () => void;
  parent?: ChoresParentTools;
}

/**
 * The chores board as one column per person (user, 2026-12-21): what each person
 * has left today on top, their week and month below, their points and what they
 * are saving for in the header, Anyone last. A phone shows one person at a time,
 * with a tab for each. Parent mode adds quick points, new chores and one-time jobs
 * to each column, and Approve and Not yet under a kid's waiting chore.
 */
export function ChoresPeopleBoard({
  board,
  lanes,
  isMobile,
  fillHeight = false,
  activeMemberId,
  onEdit,
  onArchive,
  onComplete,
  onUncomplete,
  onOpenRewards,
  parent,
}: ChoresPeopleBoardProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const shownKey =
    lanes.find((lane) => lane.key === picked)?.key ?? lanes[0]?.key;

  const renderLane = (lane: ChoreLane) => (
    <PersonLane
      key={lane.key}
      lane={lane}
      single={isMobile}
      board={board}
      fillHeight={fillHeight && !isMobile}
      activeMemberId={activeMemberId}
      onEdit={onEdit}
      onArchive={onArchive}
      onComplete={onComplete}
      onUncomplete={onUncomplete}
      onOpenRewards={onOpenRewards}
      parent={parent}
    />
  );

  if (isMobile) {
    const shown = lanes.find((lane) => lane.key === shownKey);
    return (
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Whose chores"
          className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1"
        >
          {lanes.map((lane) => {
            const selected = lane.key === shownKey;
            return (
              <button
                key={lane.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setPicked(lane.key)}
                className={cn(
                  "flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors",
                  selected
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-foreground",
                )}
              >
                <span>{lane.member?.name ?? "Anyone"}</span>
                {lane.todayLeft > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-xs font-semibold",
                      selected ? "bg-primary-foreground/20" : "bg-card",
                    )}
                  >
                    {lane.todayLeft}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {shown && renderLane(shown)}
      </div>
    );
  }

  return (
    // Columns share the width; past a few people they keep a readable width and
    // the row scrolls sideways rather than squeezing chore titles.
    <div
      className={cn(
        "flex gap-4 overflow-x-auto pb-1",
        fillHeight && "min-h-0 flex-1",
      )}
    >
      {lanes.map(renderLane)}
    </div>
  );
}

interface PersonLaneProps
  extends Omit<ChoresPeopleBoardProps, "lanes" | "isMobile"> {
  lane: ChoreLane;
  /** The only column showing (a phone): it takes the full width. */
  single?: boolean;
}

function PersonLane({
  lane,
  single = false,
  board,
  fillHeight,
  activeMemberId,
  onEdit,
  onArchive,
  onComplete,
  onUncomplete,
  onOpenRewards,
  parent,
}: PersonLaneProps) {
  const memberMap = useFamilyMemberMap();
  const member = lane.member;
  const name = member?.name ?? "Anyone";
  const label = member ? `${member.name}'s chores` : "Anyone";
  const todayTotal = lane.today?.summary.total ?? 0;
  const todayDone = lane.today?.summary.completed ?? 0;
  const progress =
    todayTotal === 0 ? 0 : Math.round((todayDone / todayTotal) * 100);
  const barColor = member ? memberColor(member.color).bg : "bg-primary";
  const known = member ? memberMap.get(member.id) : undefined;

  const scopeFor = (key: "today" | "thisWeek" | "thisMonth") => board[key];
  const needsParent = (group: ChoreAssigneeGroupData) =>
    Boolean(parent && group.chores.some((c) => parent.completionFor(c)));

  const renderGroup = (
    key: "today" | "thisWeek" | "thisMonth",
    group: ChoreAssigneeGroupData,
  ) => {
    const scope = scopeFor(key);
    return (
      <ChoreAssigneeGroup
        group={group}
        activeScope={scope.scope}
        activeMemberId={activeMemberId}
        hideHeader
        onEdit={onEdit ? (chore) => onEdit(scope, chore) : undefined}
        onArchive={onArchive ? (chore) => onArchive(scope, chore) : undefined}
        onComplete={(chore, by) => onComplete(scope, chore, by)}
        onUncomplete={(chore) => onUncomplete(scope, chore)}
        keepInView={
          parent ? (chore) => Boolean(parent.completionFor(chore)) : undefined
        }
        renderAfterRow={
          parent
            ? (chore) => {
                const completionId = parent.completionFor(chore);
                if (!completionId) return null;
                return (
                  <div className="flex gap-2 pl-12">
                    <Button
                      type="button"
                      size="sm"
                      className="min-h-11"
                      disabled={parent.busy}
                      aria-label={`Approve ${chore.title}`}
                      onClick={() => parent.onDecide(completionId, true)}
                    >
                      Approve
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="min-h-11"
                      disabled={parent.busy}
                      aria-label={`Not yet: ${chore.title}`}
                      onClick={() => parent.onDecide(completionId, false)}
                    >
                      Not yet
                    </Button>
                  </div>
                );
              }
            : undefined
        }
      />
    );
  };

  return (
    <section
      aria-label={label}
      className={cn(
        "flex flex-col rounded-lg border border-border bg-card",
        single ? "w-full min-w-0" : "min-w-[18rem] flex-1",
        fillHeight && "min-h-0",
        member && member.id === activeMemberId && "border-primary/40",
      )}
    >
      <header className="shrink-0 space-y-3 p-4 pb-3">
        <div className="flex items-center gap-3">
          {member ? (
            <MemberAvatar
              name={member.name}
              color={member.color}
              avatarUrl={known?.avatarUrl}
              hat={known?.hat}
              className="h-11 w-11 text-base"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold leading-6 text-foreground">
              {name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {todayTotal === 0
                ? "Nothing today"
                : lane.todayLeft > 0
                  ? `${lane.todayLeft} left today`
                  : "All done today"}
            </p>
          </div>
          {member && (
            <PointsChip
              memberId={member.id}
              name={member.name}
              onOpen={onOpenRewards}
            />
          )}
        </div>
        {todayTotal > 0 && (
          <div
            role="progressbar"
            aria-label={`${name} progress today`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div
              className={cn("h-full rounded-full transition-[width]", barColor)}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
        {member && <SavingFor memberId={member.id} />}
        {parent && (
          <ParentRow
            memberId={member?.id ?? null}
            name={member?.name ?? null}
            parent={parent}
          />
        )}
      </header>

      <div
        className={cn(
          "space-y-4 px-4 pb-4",
          fillHeight && "min-h-0 flex-1 overflow-y-auto",
        )}
        data-slot="lane-body"
      >
        {lane.today ? (
          renderGroup("today", lane.today)
        ) : (
          <p className="rounded-lg border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
            No chores today.
          </p>
        )}
        {lane.thisWeek && (
          <LaterSection
            title="This week"
            group={lane.thisWeek}
            needsParent={needsParent(lane.thisWeek)}
          >
            {renderGroup("thisWeek", lane.thisWeek)}
          </LaterSection>
        )}
        {lane.thisMonth && (
          <LaterSection
            title="This month"
            group={lane.thisMonth}
            needsParent={needsParent(lane.thisMonth)}
          >
            {renderGroup("thisMonth", lane.thisMonth)}
          </LaterSection>
        )}
      </div>
    </section>
  );
}

/** This week's or this month's chores: open while some are left, folded when done. */
function LaterSection({
  title,
  group,
  needsParent = false,
  children,
}: {
  title: string;
  group: ChoreAssigneeGroupData;
  /** A chore inside waits for Parent mode's decision: open to show it. */
  needsParent?: boolean;
  children: ReactNode;
}) {
  const left = group.summary.remaining;
  const [open, setOpen] = useState(left > 0 || needsParent);
  useEffect(() => {
    if (needsParent) setOpen(true);
  }, [needsParent]);
  const label = left > 0 ? `${title}, ${left} left` : `${title}, all done`;
  return (
    <div className="border-t border-border/70 pt-3">
      <button
        type="button"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-foreground hover:bg-muted/60"
      >
        {open ? (
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        )}
        <span className="flex-1 text-left">{title}</span>
        <span className="text-xs font-medium text-muted-foreground">
          {left > 0 ? `${left} left` : "All done"}
        </span>
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  );
}

/** Points that can still be spent: the balance less what waits on a parent. */
function useAvailablePoints(memberId: string): number | null {
  const points = useChorePoints();
  const waiting = useRewardShop().data?.waiting ?? [];
  const row = points.data?.find((p) => p.memberId === memberId);
  if (!row) return null;
  const held = waiting
    .filter((r) => r.memberId === memberId)
    .reduce((sum, r) => sum + r.points, 0);
  return Math.max(0, row.points - held);
}

function PointsChip({
  memberId,
  name,
  onOpen,
}: {
  memberId: string;
  name: string;
  onOpen?: () => void;
}) {
  const available = useAvailablePoints(memberId);
  if (available === null) return null;
  return (
    <button
      type="button"
      aria-label={`${name} has ${available} point${available === 1 ? "" : "s"}. Open rewards`}
      onClick={onOpen}
      className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-amber-400/15 px-3 text-sm font-semibold text-foreground transition-colors hover:bg-amber-400/25"
    >
      <span aria-hidden="true">⭐</span>
      {available}
    </button>
  );
}

function SavingFor({ memberId }: { memberId: string }) {
  const available = useAvailablePoints(memberId);
  const rewards = useRewardShop().data?.rewards ?? [];
  if (available === null) return null;
  const next = nextRewardFor(rewards, memberId, available);
  if (!next) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {next.short} more for {next.reward.title}
    </p>
  );
}

function ParentRow({
  memberId,
  name,
  parent,
}: {
  memberId: string | null;
  name: string | null;
  parent: ChoresParentTools;
}) {
  const forWhom = name ?? "anyone";
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-muted/60 p-1.5">
      {memberId &&
        name &&
        QUICK_POINTS.map((points) => (
          <Button
            key={points}
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11 min-w-11 bg-card px-2.5"
            disabled={parent.busy}
            aria-label={
              points > 0
                ? `Give ${name} ${points} point${points === 1 ? "" : "s"}`
                : `Take ${-points} point${points === -1 ? "" : "s"} from ${name}`
            }
            onClick={() => parent.onGive(memberId, points)}
          >
            {points > 0 ? `+${points}` : `−${-points}`}
          </Button>
        ))}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="min-h-11 gap-1 px-2.5"
        aria-label={`Add a chore for ${forWhom}`}
        onClick={() => parent.onAdd(memberId, false)}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Chore
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="min-h-11 gap-1 px-2.5"
        aria-label={`Add a one-time job for ${forWhom}`}
        onClick={() => parent.onAdd(memberId, true)}
      >
        <Sparkles className="h-4 w-4" aria-hidden="true" />
        One-time job
      </Button>
    </div>
  );
}
