import {
  AlertCircle,
  ClipboardList,
  Lock,
  Plus,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  ApiException,
  isStaleChorePeriodError,
  useAdjustPoints,
  useChoresBoard,
  useCompleteChoreForCurrentPeriod,
  useCreateChoreTemplate,
  useDecideChoreApprovals,
  useFamilyMemberMap,
  useFamilyMembers,
  useOpenPendingApprovals,
  usePendingApprovalCount,
  useUncompleteChoreForCurrentPeriod,
  useUpdateChoreTemplate,
} from "@/api";
import { ChoreApprovalsSheet } from "@/components/chores/chore-approvals-sheet";
import { ChoreFormSheet } from "@/components/chores/chore-form-sheet";
import { buildChoreLanes } from "@/components/chores/chore-lanes";
import { ChoreLogSheet } from "@/components/chores/chore-log-sheet";
import {
  type ChoresParentTools,
  ChoresPeopleBoard,
} from "@/components/chores/chores-people-board";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import {
  FloatingActionButton,
  MOBILE_FAB_SCROLL_PADDING,
  OfflineUnavailable,
  PersonViewNote,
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
import type { ChoreFormData, ChoreFormInput } from "@/lib/validations";
import { useAppStore, useParentGraceStore, useThemeStore } from "@/stores";

function showStalePeriodRecovery(error: ApiException) {
  if (!isStaleChorePeriodError(error)) return;

  toast({
    title: "Chores were out of date",
    description: "Refreshing the board. Try that again.",
    variant: "destructive",
  });
}

interface PinUntick {
  scope: ChoreScopeBoard;
  chore: ChoreBoardItem;
}

export function ChoresView() {
  const isMobile = useIsMobile();
  const isLargeScreen = useIsLargeScreen();
  // A new chore's starting values: who it is for and whether it is a one-time job.
  const [createDefaults, setCreateDefaults] =
    useState<Partial<ChoreFormInput> | null>(null);
  const isCreateOpen = createDefaults !== null;
  const setCreateOpen = (open: boolean) => setCreateDefaults(open ? {} : null);
  const [pointsBusy, setPointsBusy] = useState(false);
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
      setCreateDefaults(null);
      setEditingChore(null);
    }
  }, [isKidProfile, isManaging]);

  useEffect(() => {
    if (isManaging && !grace) {
      setManaging(false);
      setCreateDefaults(null);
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

  const board: ChoresBoard | undefined = data?.data;
  const lanes = useMemo(
    () => (board ? buildChoreLanes(board, members, activeMemberId) : []),
    [board, members, activeMemberId],
  );
  const hasRoutines =
    lanes.length > 0 &&
    lanes.some((lane) => lane.today || lane.thisWeek || lane.thisMonth);
  const activeFrom = board?.today.periodStartDate;
  const canCreate = Boolean(activeFrom) && !isLoading && !isError;

  // Parent mode's quick tools need the parent's 5-minute unlock: points and
  // decisions go to the server with it. Without any parent PIN set up there is
  // no unlock, so only adding and editing chores is offered.
  const parentMode = effectiveManaging && grace !== null;
  const adjustPoints = useAdjustPoints();
  const decide = useDecideChoreApprovals();
  const openPending = useOpenPendingApprovals();
  const openPendingAsync = openPending.mutateAsync;
  const [pending, setPending] = useState<Map<string, string>>(new Map());
  const boardStamp = data ? JSON.stringify(data.data.today.summary) : "";

  // The waiting chores behind the board's "waiting for a parent" ticks, so Parent
  // mode can approve them in place. Read again whenever the board changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: boardStamp re-reads after a tick or a decision
  useEffect(() => {
    if (!parentMode || !grace) {
      setPending(new Map());
      return;
    }
    let cancelled = false;
    openPendingAsync({
      approverMemberId: grace.approverMemberId,
      pin: grace.pin,
    })
      .then((response) => {
        if (cancelled) return;
        // The newest period wins: that is the tick the board shows.
        const sorted = [...response.data].sort((a, b) =>
          a.periodStartDate.localeCompare(b.periodStartDate),
        );
        setPending(
          new Map(
            sorted.map((item) => [item.choreTemplateId, item.completionId]),
          ),
        );
      })
      .catch(() => {
        if (!cancelled) setPending(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [
    parentMode,
    grace?.approverMemberId,
    grace?.pin,
    boardStamp,
    openPendingAsync,
  ]);

  const failedAsParent = (error: unknown, fallback: string) => {
    // A refused pass (locked from another screen) ends Parent mode.
    if (error instanceof ApiException && error.status === 403) {
      endGrace(error.message);
      return;
    }
    toast({
      title: fallback,
      description: error instanceof Error ? error.message : undefined,
      variant: "destructive",
    });
  };

  const parentTools: ChoresParentTools | undefined =
    parentMode && grace
      ? {
          busy: pointsBusy,
          onGive: async (memberId, points) => {
            const who = memberMap.get(memberId)?.name ?? "them";
            setPointsBusy(true);
            try {
              const result = await adjustPoints.mutateAsync({
                approverMemberId: grace.approverMemberId,
                pin: grace.pin,
                memberId,
                points,
              });
              toast({
                title:
                  points > 0
                    ? `Gave ${who} ${points} point${points === 1 ? "" : "s"}`
                    : `Took ${-points} point${points === -1 ? "" : "s"} from ${who}`,
                description: `${who} has ${result.data.points} now.`,
              });
            } catch (error) {
              failedAsParent(error, "Points didn't change");
            } finally {
              setPointsBusy(false);
            }
          },
          onAdd: (memberId, oneTime) =>
            setCreateDefaults({
              assignedToMemberIds: memberId ? [memberId] : [],
              ...(oneTime ? { cadence: "ONCE" as const } : {}),
            }),
          completionFor: (chore) =>
            chore.completed && chore.status === "PENDING"
              ? pending.get(chore.templateId)
              : undefined,
          onDecide: async (completionId, approve) => {
            setPointsBusy(true);
            try {
              await decide.mutateAsync({
                approverMemberId: grace.approverMemberId,
                pin: grace.pin,
                ...(approve
                  ? { approve: [completionId] }
                  : { reject: [completionId] }),
              });
            } catch (error) {
              failedAsParent(error, "That didn't go through");
            } finally {
              setPointsBusy(false);
            }
          },
        }
      : undefined;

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
            {!isMobile && (
              <h1 className="text-[24px] leading-8 font-semibold text-foreground">
                Chores
              </h1>
            )}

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
                  <UserCog className="h-4 w-4" aria-hidden="true" />
                  Parent mode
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
                      Leave parent mode
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          <PersonViewNote
            className="mb-4"
            detail={(name) => `${name}'s chores and the ones anyone can do`}
          />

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

          {!isLoading && !isError && board && hasRoutines && (
            <ChoresPeopleBoard
              board={board}
              lanes={lanes}
              isMobile={isMobile}
              fillHeight={isLargeScreen}
              activeMemberId={activeMember?.id ?? null}
              onEdit={
                effectiveManaging
                  ? (_scope, chore) => setEditingChore(chore)
                  : undefined
              }
              onArchive={effectiveManaging ? handleArchive : undefined}
              onComplete={handleComplete}
              onUncomplete={handleUncomplete}
              onOpenRewards={() => setActiveModule("rewards")}
              parent={parentTools}
            />
          )}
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
        title="Parent mode"
        initialHeight="half"
      >
        <div className="py-2">
          <ParentPinPad
            prompt="Enter a parent PIN to change chores and give points"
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
        title={
          createDefaults?.cadence === "ONCE" ? "New one-time job" : undefined
        }
        defaultValues={createDefaults ?? undefined}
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
