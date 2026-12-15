import { Lock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  ApiException,
  useDecideChoreApprovals,
  useDecidePointRequests,
  useDecideRedemptions,
  useFamilyData,
  useFamilyMembers,
  useOpenPendingApprovals,
  usePointRequests,
  useRewardShop,
} from "@/api";
import { useDecideMovieAsk, useMovieAsks } from "@/api/hooks/use-movie-night";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { formatDateTimeInZone } from "@/lib/chore-times";
import type {
  MovieAsk,
  PendingChoreApproval,
  PointRequest,
  Redemption,
} from "@/lib/types";
import { PARENT_GRACE_IDLE_MS, useParentGraceStore } from "@/stores";
import { MovieAskApprovals } from "./movie-ask-approvals";
import { ParentPinPad } from "./parent-pin-pad";

interface ChoreApprovalsSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

/** An unlocked sheet relocks after this long without a tap. */
export const APPROVALS_AUTO_LOCK_MS = PARENT_GRACE_IDLE_MS;

interface Session {
  approverMemberId: string;
  approverName: string;
  /** Held in this component's memory only, never stored. */
  pin: string;
}

function chores(count: number): string {
  return `${count} chore${count === 1 ? "" : "s"}`;
}

function pointsLabel(item: PendingChoreApproval): string {
  if (item.points === null) return "No points set";
  return `${item.points} point${item.points === 1 ? "" : "s"}`;
}

/**
 * Kids' ticked chores, and asks for points, rewards and movies, waiting for a parent. One PIN opens the list for a whole
 * round of approving. The unlock holds on this device for 5 minutes (user,
 * 2026-12-01), so closing and reopening the sheet offers to go ahead as that
 * parent without a PIN; two minutes without a tap, the screensaver, another
 * profile being chosen, or Lock ends it (see the parent grace store), so a kid
 * who comes along later finds it asking for a PIN. Either parent can decide any kid's chores. The same daily
 * chore ticked on several days waits once per day, each with its own time.
 */
export function ChoreApprovalsSheet({
  isOpen,
  onClose,
}: ChoreApprovalsSheetProps) {
  const openPending = useOpenPendingApprovals();
  const decide = useDecideChoreApprovals();
  const decidePointRequests = useDecidePointRequests();
  const decideRewards = useDecideRedemptions();
  // The asks themselves are no secret (the shop shows them); deciding needs the PIN.
  const shop = useRewardShop();
  const pointRequestsQuery = usePointRequests();
  // Only while open: Chores and Rewards keep this sheet mounted but closed.
  const movieAsksQuery = useMovieAsks(isOpen);
  const decideMovie = useDecideMovieAsk();
  const members = useFamilyMembers();
  const timeZone = useFamilyData()?.timezone;
  const grace = useParentGraceStore((state) => state.grace);
  const graceEndedBecause = useParentGraceStore((state) => state.endedBecause);
  const endGrace = useParentGraceStore((state) => state.end);

  const [session, setSession] = useState<Session | null>(null);
  const [items, setItems] = useState<PendingChoreApproval[]>([]);
  const [decidedAny, setDecidedAny] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [decliningPointId, setDecliningPointId] = useState<string | null>(null);
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const lock = useCallback((notice: string | null) => {
    setSession(null);
    setItems([]);
    setDecidedAny(false);
    setStatus(null);
    setRejectingId(null);
    setDecliningPointId(null);
    setDecliningId(null);
    setReason("");
    setLockNotice(notice);
  }, []);

  useEffect(() => {
    if (!isOpen) lock(null);
  }, [isOpen, lock]);

  // The parent's unlock ended on this device (idle, screensaver, another
  // profile, Lock elsewhere, 5 minutes): the open list locks with it.
  useEffect(() => {
    if (session && !grace) lock(graceEndedBecause);
  }, [session, grace, graceEndedBecause, lock]);

  const unlock = async (approverMemberId: string, pin: string) => {
    const response = await openPending.mutateAsync({ approverMemberId, pin });
    setItems(response.data);
    setDecidedAny(false);
    setStatus(null);
    setLockNotice(null);
    setSession({
      approverMemberId,
      approverName:
        members.find((m) => m.id === approverMemberId)?.name ?? "a parent",
      pin,
    });
  };

  // A trusted phone renews its pass while the list is open; the newest one counts.
  const passFor = (parent: Session) =>
    grace?.approverMemberId === parent.approverMemberId
      ? grace.pin
      : parent.pin;

  const decideOn = async (
    ids: string[],
    kind: "approve" | "reject",
    done: string,
  ) => {
    if (!session || busy || ids.length === 0) return;
    setBusy(true);
    const trimmed = reason.trim();
    try {
      await decide.mutateAsync({
        approverMemberId: session.approverMemberId,
        pin: passFor(session),
        ...(kind === "approve"
          ? { approve: ids }
          : { reject: ids, ...(trimmed ? { reason: trimmed } : {}) }),
      });
      setItems((current) =>
        current.filter((item) => !ids.includes(item.completionId)),
      );
      setDecidedAny(true);
      setStatus(done);
      setRejectingId(null);
      setReason("");
    } catch (error) {
      // A refused PIN (say it was locked from another screen) ends the session.
      if (error instanceof ApiException && error.status === 403) {
        // Refused on this device everywhere, not just in this sheet.
        lock(error.message);
        endGrace(error.message);
      } else {
        setStatus(
          error instanceof Error ? error.message : "That didn't go through.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const asks = session ? (shop.data?.waiting ?? []) : [];
  const pointRequests: PointRequest[] = session
    ? (pointRequestsQuery.data ?? [])
    : [];

  const movieAsks = session
    ? (movieAsksQuery.data ?? []).filter((ask) => ask.status === "WAITING")
    : [];

  // The parent's unlock goes along by itself (X-Parent-Pass), so no PIN here.
  const decideOnMovie = async (
    ask: MovieAsk,
    decision: "approve" | "decline",
  ) => {
    if (!session || busy) return;
    setBusy(true);
    try {
      await decideMovie.mutateAsync({ id: ask.id, decision });
      setDecidedAny(true);
      setStatus(
        decision === "approve"
          ? `Sent ${ask.title} to Seerr.`
          : `Declined ${ask.title}.`,
      );
    } catch (error) {
      if (error instanceof ApiException && error.status === 403) {
        lock(error.message);
        endGrace(error.message);
      } else {
        setStatus(
          error instanceof Error ? error.message : "That didn't go through.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const decideOnPointRequests = async (
    ids: string[],
    kind: "approve" | "decline",
    done: string,
  ) => {
    if (!session || busy || ids.length === 0) return;
    setBusy(true);
    const trimmed = reason.trim();
    try {
      await decidePointRequests.mutateAsync({
        approverMemberId: session.approverMemberId,
        pin: passFor(session),
        ...(kind === "approve"
          ? { approve: ids }
          : { decline: ids, ...(trimmed ? { reason: trimmed } : {}) }),
      });
      setDecidedAny(true);
      setStatus(done);
      setDecliningPointId(null);
      setReason("");
    } catch (error) {
      if (error instanceof ApiException && error.status === 403) {
        lock(error.message);
        endGrace(error.message);
      } else {
        setStatus(
          error instanceof Error ? error.message : "That didn't go through.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const decideOnReward = async (
    ask: Redemption,
    kind: "approve" | "decline",
    done: string,
  ) => {
    if (!session || busy) return;
    setBusy(true);
    const trimmed = reason.trim();
    try {
      await decideRewards.mutateAsync({
        approverMemberId: session.approverMemberId,
        pin: passFor(session),
        ...(kind === "approve"
          ? { approve: [ask.id] }
          : { decline: [ask.id], ...(trimmed ? { reason: trimmed } : {}) }),
      });
      setDecidedAny(true);
      setStatus(done);
      setDecliningId(null);
      setReason("");
    } catch (error) {
      if (error instanceof ApiException && error.status === 403) {
        // Refused on this device everywhere, not just in this sheet.
        lock(error.message);
        endGrace(error.message);
      } else {
        setStatus(
          error instanceof Error ? error.message : "That didn't go through.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Approvals"
      initialHeight="full"
    >
      <div className="space-y-4 py-2">
        {!session ? (
          <>
            {lockNotice && (
              <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {lockNotice}
              </p>
            )}
            <ParentPinPad
              prompt="Who is approving?"
              submitLabel="Open"
              opensOnly
              onSubmit={unlock}
            />
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-muted-foreground">
                Approving as {session.approverName}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11"
                onClick={() => {
                  lock(null);
                  endGrace(null);
                }}
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                Lock
              </Button>
            </div>

            {status && (
              <p
                role="status"
                className="rounded-lg bg-muted px-3 py-2 text-sm font-medium text-foreground"
              >
                {status}
              </p>
            )}

            {items.length === 0 &&
            pointRequests.length === 0 &&
            movieAsks.length === 0 &&
            asks.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {decidedAny
                  ? "All caught up."
                  : "Nothing is waiting for a parent."}
              </p>
            ) : items.length === 0 ? null : (
              <>
                <Button
                  type="button"
                  className="h-12 w-full"
                  disabled={busy}
                  onClick={() =>
                    decideOn(
                      items.map((item) => item.completionId),
                      "approve",
                      `Approved ${chores(items.length)}.`,
                    )
                  }
                >
                  Approve all {items.length}
                </Button>
                <ul aria-label="Waiting for a parent" className="space-y-2">
                  {items.map((item) => {
                    const rejecting = rejectingId === item.completionId;
                    return (
                      <li
                        key={item.completionId}
                        className="space-y-3 rounded-xl border border-border bg-card p-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">
                              {item.choreTitle}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {item.memberName} · ticked{" "}
                              {formatDateTimeInZone(item.completedAt, timeZone)}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-medium text-muted-foreground">
                            {pointsLabel(item)}
                          </span>
                        </div>
                        {rejecting ? (
                          <div className="space-y-2">
                            <Label htmlFor={`reason-${item.completionId}`}>
                              Reason (optional)
                            </Label>
                            <Input
                              id={`reason-${item.completionId}`}
                              value={reason}
                              maxLength={200}
                              placeholder="So they know what to fix"
                              onChange={(event) =>
                                setReason(event.target.value)
                              }
                              className="bg-input"
                            />
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                variant="destructive"
                                className="min-h-11 flex-1"
                                aria-label={`Reject ${item.choreTitle}`}
                                disabled={busy}
                                onClick={() =>
                                  decideOn(
                                    [item.completionId],
                                    "reject",
                                    `Rejected ${item.choreTitle} for ${item.memberName}.`,
                                  )
                                }
                              >
                                Reject
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                className="min-h-11"
                                onClick={() => {
                                  setRejectingId(null);
                                  setReason("");
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              className="min-h-11 flex-1"
                              disabled={busy}
                              onClick={() =>
                                decideOn(
                                  [item.completionId],
                                  "approve",
                                  `Approved ${item.choreTitle} for ${item.memberName}.`,
                                )
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              className="min-h-11 flex-1"
                              disabled={busy}
                              onClick={() => {
                                setRejectingId(item.completionId);
                                setReason("");
                              }}
                            >
                              Reject
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {pointRequests.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    Point requests
                  </h3>
                  {pointRequests.length > 1 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="min-h-9"
                      disabled={busy}
                      onClick={() =>
                        decideOnPointRequests(
                          pointRequests.map((req) => req.id),
                          "approve",
                          `Approved ${pointRequests.length} point requests.`,
                        )
                      }
                    >
                      Approve all {pointRequests.length}
                    </Button>
                  )}
                </div>
                <ul aria-label="Point requests" className="space-y-2">
                  {pointRequests.map((req) => {
                    const declining = decliningPointId === req.id;
                    return (
                      <li
                        key={req.id}
                        className="space-y-3 rounded-xl border border-border bg-card p-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">
                              {req.reason}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {req.memberName} · asked{" "}
                              {formatDateTimeInZone(req.requestedAt, timeZone)}
                            </p>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-muted-foreground">
                            <span aria-hidden="true">⭐</span>
                            <span>
                              {req.points} point{req.points === 1 ? "" : "s"}
                            </span>
                          </span>
                        </div>
                        {declining ? (
                          <div className="space-y-2">
                            <Label htmlFor={`decline-point-${req.id}`}>
                              Reason (optional)
                            </Label>
                            <Input
                              id={`decline-point-${req.id}`}
                              value={reason}
                              maxLength={200}
                              placeholder="So they know why"
                              onChange={(event) =>
                                setReason(event.target.value)
                              }
                              className="bg-input"
                            />
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                variant="destructive"
                                className="min-h-11 flex-1"
                                aria-label={`Decline ${req.reason}`}
                                disabled={busy}
                                onClick={() =>
                                  decideOnPointRequests(
                                    [req.id],
                                    "decline",
                                    `Declined ${req.reason} for ${req.memberName}.`,
                                  )
                                }
                              >
                                Decline
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                className="min-h-11"
                                onClick={() => {
                                  setDecliningPointId(null);
                                  setReason("");
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              className="min-h-11 flex-1"
                              aria-label={`Approve ${req.reason} for ${req.memberName}`}
                              disabled={busy}
                              onClick={() =>
                                decideOnPointRequests(
                                  [req.id],
                                  "approve",
                                  `Approved ${req.points} point${req.points === 1 ? "" : "s"} for ${req.memberName}.`,
                                )
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              className="min-h-11 flex-1"
                              disabled={busy}
                              onClick={() => {
                                setDecliningPointId(req.id);
                                setDecliningId(null);
                                setRejectingId(null);
                                setReason("");
                              }}
                            >
                              Decline
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {asks.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Rewards
                </h3>
                <ul aria-label="Rewards asked for" className="space-y-2">
                  {asks.map((ask) => {
                    const declining = decliningId === ask.id;
                    return (
                      <li
                        key={ask.id}
                        className="space-y-3 rounded-xl border border-border bg-card p-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">
                              {ask.rewardTitle}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {ask.memberName} · asked{" "}
                              {formatDateTimeInZone(ask.requestedAt, timeZone)}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-medium text-muted-foreground">
                            {ask.points} point{ask.points === 1 ? "" : "s"}
                          </span>
                        </div>
                        {declining ? (
                          <div className="space-y-2">
                            <Label htmlFor={`decline-${ask.id}`}>
                              Reason (optional)
                            </Label>
                            <Input
                              id={`decline-${ask.id}`}
                              value={reason}
                              maxLength={200}
                              placeholder="So they know why"
                              onChange={(event) =>
                                setReason(event.target.value)
                              }
                              className="bg-input"
                            />
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                variant="destructive"
                                className="min-h-11 flex-1"
                                aria-label={`Decline ${ask.rewardTitle}`}
                                disabled={busy}
                                onClick={() =>
                                  decideOnReward(
                                    ask,
                                    "decline",
                                    `Declined ${ask.rewardTitle} for ${ask.memberName}.`,
                                  )
                                }
                              >
                                Decline
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                className="min-h-11"
                                onClick={() => {
                                  setDecliningId(null);
                                  setReason("");
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              className="min-h-11 flex-1"
                              aria-label={`Approve ${ask.rewardTitle} for ${ask.memberName}`}
                              disabled={busy}
                              onClick={() =>
                                decideOnReward(
                                  ask,
                                  "approve",
                                  `Approved ${ask.rewardTitle} for ${ask.memberName}.`,
                                )
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              className="min-h-11 flex-1"
                              disabled={busy}
                              onClick={() => {
                                setDecliningId(ask.id);
                                setRejectingId(null);
                                setReason("");
                              }}
                            >
                              Decline
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <MovieAskApprovals
              asks={movieAsks}
              timeZone={timeZone}
              busy={busy}
              onDecide={decideOnMovie}
            />
          </>
        )}
      </div>
    </MobileSheet>
  );
}
