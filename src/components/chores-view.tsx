import {
  AlertCircle,
  ClipboardList,
  Lock,
  Plus,
  Settings2,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  type ApiException,
  isStaleChorePeriodError,
  useChorePoints,
  useChoresBoard,
  useCompleteChoreForCurrentPeriod,
  useCreateChoreTemplate,
  useFamilyMemberMap,
  useFamilyMembers,
  usePendingApprovalCount,
  useRewardShop,
  useUncompleteChoreForCurrentPeriod,
  useUpdateChoreTemplate,
} from "@/api";
import { ChoreApprovalsSheet } from "@/components/chores/chore-approvals-sheet";
import { ChoreFormSheet } from "@/components/chores/chore-form-sheet";
import { ChoreLogSheet } from "@/components/chores/chore-log-sheet";
import { ChoresBoardLarge } from "@/components/chores/chores-board-large";
import { ChoreScopeColumn } from "@/components/chores/chores-scope-column";
import {
  type ChoreScopeKey,
  ChoreScopeSwitcher,
} from "@/components/chores/chores-scope-switcher";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import {
  FloatingActionButton,
  MOBILE_FAB_SCROLL_PADDING,
  OfflineUnavailable,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { toast } from "@/components/ui/toaster";
import { useIsLargeScreen, useIsMobile } from "@/hooks";
import {
  type ChoreBoardItem,
  type ChoreScopeBoard,
  type ChoresBoard,
  cadenceTakesAGap,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ChoreFormData } from "@/lib/validations";
import { useAppStore, useParentGraceStore, useThemeStore } from "@/stores";

function hasAnyRoutines(board: ChoresBoard): boolean {
  return [board.today, board.thisWeek, board.thisMonth].some(
    (scope) => scope.summary.total > 0,
  );
}

function selectedScope(board: ChoresBoard, scope: ChoreScopeKey) {
  if (scope === "today") return board.today;
  if (scope === "thisWeek") return board.thisWeek;
  return board.thisMonth;
}

/**
 * Filters a scope board to one member's chores first, plus "Anyone" chores below
 * so they can still claim unassigned tasks, and recomputes the scope summary.
 */
function filterScopeForMember(
  scope: ChoreScopeBoard,
  memberId: string,
): ChoreScopeBoard {
  const mine = scope.assignees.filter((g) => g.member?.id === memberId);
  const anyone = scope.assignees.filter(
    (g) => g.member === null && g.chores.length > 0,
  );
  const assignees = [...mine, ...anyone];
  const total = assignees.reduce((sum, g) => sum + g.summary.total, 0);
  const completed = assignees.reduce((sum, g) => sum + g.summary.completed, 0);
  const remaining = assignees.reduce((sum, g) => sum + g.summary.remaining, 0);
  return {
    ...scope,
    assignees,
    summary: { total, completed, remaining },
  };
}

function showStalePeriodRecovery(error: ApiException) {
  if (!isStaleChorePeriodError(error)) return;

  toast({
    title: "Chores were out of date",
    description: "Refreshing the board. Try that again.",
    variant: "destructive",
  });
}

/** Kids' points balances; nothing at all when the family has no kids yet. */
function KidsPointsStrip({
  onSelectKid,
}: {
  onSelectKid: (memberId: string) => void;
}) {
  const points = useChorePoints();
  const waiting = useRewardShop().data?.waiting ?? [];
  const kids = (points.data ?? []).filter((p) => p.role === "KID");
  if (kids.length === 0) return null;
  return (
    <section aria-label="Kids' points" className="flex flex-wrap gap-2">
      {kids.map((kid) => {
        const held = waiting
          .filter((r) => r.memberId === kid.memberId)
          .reduce((sum, r) => sum + r.points, 0);
        const available = Math.max(0, kid.points - held);
        return (
          <button
            key={kid.memberId}
            type="button"
            onClick={() => onSelectKid(kid.memberId)}
            className="flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 transition-colors hover:bg-muted active:scale-[0.98]"
          >
            <span className="text-sm font-semibold text-foreground">
              {kid.memberName}
            </span>
            <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
              <span aria-hidden="true">⭐</span>
              <span>
                {available} point{available === 1 ? "" : "s"}
              </span>
              {held > 0 && <span className="text-xs">({held} waiting)</span>}
            </span>
          </button>
        );
      })}
    </section>
  );
}

interface PinUntick {
  scope: ChoreScopeBoard;
  chore: ChoreBoardItem;
}

export function ChoresView() {
  const isMobile = useIsMobile();
  const isLargeScreen = useIsLargeScreen();
  const [selectedScopeKey, setSelectedScopeKey] =
    useState<ChoreScopeKey>("today");
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [editingChore, setEditingChore] = useState<ChoreBoardItem | null>(null);
  const [isApprovalsOpen, setApprovalsOpen] = useState(false);
  const [isLogOpen, setLogOpen] = useState(false);
  const [isManaging, setManaging] = useState(false);
  const [isManagePinOpen, setManagePinOpen] = useState(false);
  const [pinUntick, setPinUntick] = useState<PinUntick | null>(null);

  const memberMap = useFamilyMemberMap();
  const members = useFamilyMembers();
  const activeMemberId = useThemeStore(
    (state) => state.person?.memberId ?? null,
  );
  const showPerson = useThemeStore((state) => state.showPerson);
  const setActiveModule = useAppStore((state) => state.setActiveModule);
  const grace = useParentGraceStore((state) => state.grace);
  const endGrace = useParentGraceStore((state) => state.end);

  const activeMember = activeMemberId
    ? memberMap.get(activeMemberId)
    : undefined;
  const isKidProfile = activeMember?.role === "KID";
  const anyParentHasPin = members.some(
    (m) => (m.role ?? "PARENT") === "PARENT" && m.hasPin,
  );
  const effectiveManaging = !isKidProfile && (isManaging || !anyParentHasPin);

  // Auto-lock chore management if a kid's profile is selected or parent grace expires.
  useEffect(() => {
    if (isKidProfile && isManaging) {
      setManaging(false);
      setCreateOpen(false);
      setEditingChore(null);
    }
  }, [isKidProfile, isManaging]);

  useEffect(() => {
    if (isManaging && !grace) {
      setManaging(false);
      setCreateOpen(false);
      setEditingChore(null);
    }
  }, [isManaging, grace]);

  const pendingCount = usePendingApprovalCount().data ?? 0;
  const { data, isError, isLoading } = useChoresBoard();
  const createTemplate = useCreateChoreTemplate({
    onSuccess: () => setCreateOpen(false),
  });
  const updateTemplate = useUpdateChoreTemplate();
  const completeCurrentPeriod = useCompleteChoreForCurrentPeriod({
    onError: showStalePeriodRecovery,
  });
  const uncompleteCurrentPeriod = useUncompleteChoreForCurrentPeriod({
    onError: showStalePeriodRecovery,
  });

  const rawBoard = data?.data;
  const board: ChoresBoard | undefined =
    rawBoard && activeMember
      ? {
          ...rawBoard,
          today: filterScopeForMember(rawBoard.today, activeMember.id),
          thisWeek: filterScopeForMember(rawBoard.thisWeek, activeMember.id),
          thisMonth: filterScopeForMember(rawBoard.thisMonth, activeMember.id),
        }
      : rawBoard;

  const hasRoutines = board ? hasAnyRoutines(board) : false;
  const visibleScopes = board
    ? isMobile
      ? [selectedScope(board, selectedScopeKey)]
      : [board.today, board.thisWeek, board.thisMonth]
    : [];
  const activeFrom = rawBoard?.today.periodStartDate;
  const canCreate = Boolean(activeFrom) && !isLoading && !isError;

  const handleOpenManage = () => {
    if (grace) {
      setManaging(true);
    } else {
      setManagePinOpen(true);
    }
  };

  const handleCreate = (values: ChoreFormData) => {
    if (!activeFrom) return;

    createTemplate.mutate({
      title: values.title,
      assignedToMemberIds: values.assignedToMemberIds,
      cadence: values.cadence,
      daysOfWeek: values.daysOfWeek,
      activeFrom,
      points: values.points,
      repeatEveryDays: values.repeatEveryDays,
      timeOfDay: values.timeOfDay,
      icon: values.icon,
    });
  };

  const handleEditSave = (values: ChoreFormData) => {
    if (!editingChore) return;
    const nextAssignee = values.assignedToMemberIds?.[0];
    updateTemplate.mutate(
      {
        id: editingChore.templateId,
        request: {
          title: values.title,
          ...(nextAssignee ? { assignedToMemberId: nextAssignee } : {}),
          cadence: values.cadence,
          daysOfWeek:
            values.cadence === "WEEKLY" ? (values.daysOfWeek ?? []) : [],
          points: values.points,
          ...(cadenceTakesAGap(values.cadence) && values.repeatEveryDays
            ? { repeatEveryDays: values.repeatEveryDays }
            : {}),
          ...(values.timeOfDay
            ? { timeOfDay: values.timeOfDay }
            : { clearTimeOfDay: true }),
          icon: values.icon ?? "",
        },
      },
      {
        onSuccess: () => setEditingChore(null),
      },
    );
  };

  const handleArchive = (_scope: ChoreScopeBoard, chore: ChoreBoardItem) => {
    updateTemplate.mutate({
      id: chore.templateId,
      request: { archived: true },
    });
  };

  const handleComplete = (
    scope: ChoreScopeBoard,
    chore: ChoreBoardItem,
    completedByMemberId?: string,
  ) => {
    completeCurrentPeriod.mutate({
      templateId: chore.templateId,
      request: {
        scope: scope.scope,
        periodStartDate: scope.periodStartDate,
        ...(completedByMemberId ? { completedByMemberId } : {}),
      },
    });
  };

  const handleUncomplete = (scope: ChoreScopeBoard, chore: ChoreBoardItem) => {
    // Taking back a kid's approved points needs a parent, so a kid cannot undo
    // a parent's decision. Pending ticks and parents' own chores untick freely.
    const creditedId = chore.completedByMemberId ?? chore.assignedToMemberId;
    const credited = creditedId ? memberMap.get(creditedId) : undefined;
    if (chore.status === "APPROVED" && credited?.role === "KID") {
      setPinUntick({ scope, chore });
      return;
    }
    uncompleteCurrentPeriod.mutate({
      templateId: chore.templateId,
      request: {
        scope: scope.scope,
        periodStartDate: scope.periodStartDate,
      },
    });
  };

  const handleSelectKidPill = () => {
    setActiveModule("rewards");
  };

  return (
    <>
      <div
        className={cn(
          "flex-1 p-4 sm:p-6",
          isLargeScreen ? "flex min-h-0 flex-col" : "overflow-y-auto",
        )}
        style={{
          paddingBottom: isMobile ? MOBILE_FAB_SCROLL_PADDING : undefined,
        }}
      >
        <div
          className={cn(
            "mx-auto",
            isLargeScreen
              ? "flex min-h-0 w-full max-w-[1600px] flex-1 flex-col"
              : "max-w-6xl",
          )}
        >
          <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
            <div className="space-y-3">
              {!isMobile && (
                <h1 className="text-[24px] leading-8 font-semibold text-foreground">
                  Chores
                </h1>
              )}
              {isMobile && (
                <ChoreScopeSwitcher
                  value={selectedScopeKey}
                  onChange={setSelectedScopeKey}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {pendingCount > 0 && (
                <Button
                  type="button"
                  className="min-h-11"
                  onClick={() => setApprovalsOpen(true)}
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  {pendingCount} to approve
                </Button>
              )}

              {board && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setLogOpen(true)}
                >
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  Chore log
                </Button>
              )}

              {!isKidProfile && !effectiveManaging && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 gap-2"
                  onClick={handleOpenManage}
                >
                  <Settings2 className="h-4 w-4" aria-hidden="true" />
                  Manage chores
                </Button>
              )}

              {effectiveManaging && (
                <>
                  {!isMobile && (
                    <Button
                      type="button"
                      className="min-h-11 gap-1.5"
                      aria-label="Add recurring chore"
                      disabled={!canCreate}
                      onClick={() => setCreateOpen(true)}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add chore
                    </Button>
                  )}
                  {anyParentHasPin && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="min-h-11 gap-1.5"
                      onClick={() => {
                        setManaging(false);
                        endGrace(null);
                      }}
                    >
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      Lock
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {activeMember && (
            <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 px-3.5 py-2 text-sm">
              <span className="font-medium text-foreground">
                Showing {activeMember.name}&apos;s chores
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 gap-1 px-2.5"
                onClick={() => showPerson(null)}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Show everyone
              </Button>
            </div>
          )}

          {board && !activeMember && (
            <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
              <KidsPointsStrip onSelectKid={handleSelectKidPill} />
            </div>
          )}

          {isLoading && (
            <div className="py-16 text-center text-sm text-muted-foreground">
              Loading chores...
            </div>
          )}

          {isError && (
            <div className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              <AlertCircle className="h-5 w-5 shrink-0" />
              Could not load chores. Try again in a moment.
            </div>
          )}

          {/* Offline + never loaded: paused query leaves no data and no error. */}
          {!isLoading && !isError && !board && (
            <OfflineUnavailable label="chores" />
          )}

          {!isLoading && !isError && board && !hasRoutines && (
            <div className="rounded-lg border border-dashed border-border px-6 py-14 text-center">
              <h2 className="text-lg font-semibold text-foreground">
                {activeMember
                  ? `No chores for ${activeMember.name}`
                  : "No recurring chores yet"}
              </h2>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-muted-foreground">
                {activeMember
                  ? "All clear for now."
                  : "Add a daily, weekly, or monthly routine to get started."}
              </p>
            </div>
          )}

          {!isLoading &&
            !isError &&
            board &&
            hasRoutines &&
            (isLargeScreen ? (
              <ChoresBoardLarge
                today={board.today}
                thisWeek={board.thisWeek}
                thisMonth={board.thisMonth}
                activeMemberId={activeMember?.id ?? null}
                onEdit={
                  effectiveManaging
                    ? (_scope, chore) => setEditingChore(chore)
                    : undefined
                }
                onArchive={effectiveManaging ? handleArchive : undefined}
                onComplete={handleComplete}
                onUncomplete={handleUncomplete}
              />
            ) : (
              // grid-cols-1, not the implicit column: that one grows to the longest
              // chore title and pushes the card off a phone's screen.
              <div
                className={cn(
                  "grid grid-cols-1 gap-4",
                  !isMobile && "lg:grid-cols-3",
                )}
              >
                {visibleScopes.map((scope) => (
                  <ChoreScopeColumn
                    key={scope.scope}
                    scope={scope}
                    showHeading={!isMobile}
                    activeMemberId={activeMember?.id ?? null}
                    onEdit={
                      effectiveManaging
                        ? (_s, chore) => setEditingChore(chore)
                        : undefined
                    }
                    onArchive={effectiveManaging ? handleArchive : undefined}
                    onComplete={handleComplete}
                    onUncomplete={handleUncomplete}
                  />
                ))}
              </div>
            ))}
        </div>
      </div>

      <ChoreApprovalsSheet
        isOpen={isApprovalsOpen}
        onClose={() => setApprovalsOpen(false)}
      />
      <ChoreLogSheet isOpen={isLogOpen} onClose={() => setLogOpen(false)} />

      <MobileSheet
        isOpen={isManagePinOpen}
        onClose={() => setManagePinOpen(false)}
        title="Manage chores"
        initialHeight="half"
      >
        <div className="py-2">
          <ParentPinPad
            prompt="Enter a parent PIN to add, edit, or remove chores"
            submitLabel="Unlock"
            memberId={
              activeMember?.role === "PARENT" ? activeMember.id : undefined
            }
            onSubmit={async () => {
              setManaging(true);
              setManagePinOpen(false);
            }}
          />
        </div>
      </MobileSheet>

      <MobileSheet
        isOpen={pinUntick !== null}
        onClose={() => setPinUntick(null)}
        title="Take back points"
        initialHeight="half"
      >
        {pinUntick && (
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">
              Unticking{" "}
              <span className="font-semibold text-foreground">
                {pinUntick.chore.title}
              </span>{" "}
              takes back its approved points.
            </p>
            <ParentPinPad
              prompt="Who is taking the points back?"
              submitLabel="Untick"
              onSubmit={async (approverMemberId, pin) => {
                await uncompleteCurrentPeriod.mutateAsync({
                  templateId: pinUntick.chore.templateId,
                  request: {
                    scope: pinUntick.scope.scope,
                    periodStartDate: pinUntick.scope.periodStartDate,
                    approverMemberId,
                    pin,
                  },
                });
                setPinUntick(null);
              }}
            />
          </div>
        )}
      </MobileSheet>

      {isMobile && effectiveManaging && (
        <FloatingActionButton
          onClick={() => setCreateOpen(true)}
          label="Add recurring chore"
          disabled={!canCreate}
        />
      )}

      <ChoreFormSheet
        isOpen={isCreateOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
        isPending={createTemplate.isPending}
      />

      <ChoreFormSheet
        isOpen={editingChore !== null}
        onClose={() => setEditingChore(null)}
        title="Edit Chore"
        defaultValues={
          editingChore
            ? {
                title: editingChore.title,
                assignedToMemberIds: editingChore.assignedToMemberId
                  ? [editingChore.assignedToMemberId]
                  : [],
                cadence: editingChore.cadence,
                daysOfWeek: editingChore.daysOfWeek ?? [],
                points:
                  editingChore.points !== null
                    ? String(editingChore.points)
                    : "",
                repeatEveryDays: String(editingChore.repeatEveryDays ?? 1),
                timeOfDay: editingChore.timeOfDay ?? "",
                icon: editingChore.icon ?? "",
              }
            : undefined
        }
        onSubmit={handleEditSave}
        onRemove={
          editingChore
            ? () => {
                updateTemplate.mutate(
                  {
                    id: editingChore.templateId,
                    request: { archived: true },
                  },
                  { onSuccess: () => setEditingChore(null) },
                );
              }
            : undefined
        }
        isPending={updateTemplate.isPending}
      />
    </>
  );
}
