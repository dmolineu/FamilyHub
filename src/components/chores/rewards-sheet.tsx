import {
  ArrowLeft,
  Gift,
  Lock,
  Minus,
  Plus,
  Settings2,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useReducer, useState } from "react";
import {
  ApiException,
  useAdjustPoints,
  useArchiveReward,
  useAskForReward,
  useCancelPointRequest,
  useCancelRedemption,
  useChorePoints,
  useCreateReward,
  useFamilyMembers,
  useOpenRewardManagement,
  usePointRequests,
  useRewardShop,
  useSubmitPointRequest,
  useUpdateReward,
} from "@/api";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MemberMultiSelect } from "@/components/ui/member-multi-select";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { isRewardOfferedTo, type Reward } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useParentGraceStore, useScreensaverStore } from "@/stores";
import { APPROVALS_AUTO_LOCK_MS } from "./chore-approvals-sheet";
import { ParentPinPad } from "./parent-pin-pad";

interface RewardsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** Opens straight to this member's shop instead of the "Who is choosing?" screen. */
  initialMemberId?: string | null;
}

export interface RewardsContentProps {
  /** Whether the surface is mounted/active (resets transient state when false). */
  isOpen?: boolean;
  /** Opens straight to this member's shop instead of the "Who is choosing?" screen. */
  initialMemberId?: string | null;
  /**
   * When an individual profile is loaded on the wall/phone, locks the shop to that
   * member (hides other family members and "Someone else"). Parents still see Manage.
   */
  lockedMemberId?: string | null;
}

interface Session {
  approverMemberId: string;
  approverName: string;
  /** Held in this component's memory only, never stored. */
  pin: string;
}

type View =
  | { kind: "who" }
  | { kind: "shop"; memberId: string }
  | { kind: "locked"; notice: string | null }
  | { kind: "manage"; session: Session };

type ManageTab = "shop" | "points";

interface Draft {
  id: string | null;
  title: string;
  description: string;
  points: string;
  icon: string;
  /** Who it is for; empty means everyone. */
  memberIds: string[];
}

/** A parent's hand-made change to someone's points, before it is sent. */
interface PointsDraft {
  memberId: string | null;
  amount: string;
  reason: string;
}

/** A kid's ad-hoc point request before it is submitted for parent approval. */
interface PointRequestDraft {
  amount: string;
  reason: string;
}

const EMPTY_POINTS_DRAFT: PointsDraft = {
  memberId: null,
  amount: "",
  reason: "",
};

const EMPTY_POINT_REQUEST_DRAFT: PointRequestDraft = {
  amount: "",
  reason: "",
};

const QUICK_AMOUNTS = [1, 2, 5, 10] as const;

const REWARD_ICON_CHOICES = [
  "🍦",
  "🎮",
  "🎬",
  "🍕",
  "⏰",
  "🎁",
  "🧸",
  "🚲",
  "🍿",
  "🎨",
  "🎵",
  "⭐",
] as const;

const MAX_POINTS = 10_000;

function pointsText(points: number): string {
  return `${points} point${points === 1 ? "" : "s"}`;
}

/** A reward's emoji, or the gift icon when it has none. */
function RewardIcon({ icon }: { icon?: string | null }) {
  return icon ? (
    <span className="w-6 shrink-0 text-center text-2xl leading-none">
      {icon}
    </span>
  ) : (
    <Gift className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
  );
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "That didn't go through.";
}

/**
 * The rewards shop. Anyone picks who they are, asks for a reward their points cover
 * (held until a parent decides in Approvals), or submits an ad-hoc point request for
 * parent approval. Parents change the rewards and adjust points after their own PIN,
 * and that lock comes back on closing, after two minutes without a tap, or when the
 * screensaver starts, like the approvals sheet.
 */
export function RewardsContent({
  isOpen = true,
  initialMemberId,
  lockedMemberId,
}: RewardsContentProps) {
  const members = useFamilyMembers();
  const shop = useRewardShop();
  const points = useChorePoints();
  const pointRequestsQuery = usePointRequests();
  const ask = useAskForReward();
  const cancel = useCancelRedemption();
  const submitPointRequest = useSubmitPointRequest();
  const cancelPointRequest = useCancelPointRequest();
  const openManagement = useOpenRewardManagement();
  const createReward = useCreateReward();
  const updateReward = useUpdateReward();
  const archiveReward = useArchiveReward();
  const adjustPoints = useAdjustPoints();
  const screensaverActive = useScreensaverStore((s) => s.isActive);
  const grace = useParentGraceStore((state) => state.grace);
  const graceEndedBecause = useParentGraceStore((state) => state.endedBecause);
  const endGrace = useParentGraceStore((state) => state.end);

  const lockedMember = lockedMemberId
    ? members.find((m) => m.id === lockedMemberId)
    : undefined;
  const startingMemberId = lockedMemberId ?? initialMemberId ?? null;

  const [view, setView] = useState<View>(() =>
    startingMemberId
      ? { kind: "shop", memberId: startingMemberId }
      : { kind: "who" },
  );
  const [manageTab, setManageTab] = useState<ManageTab>("shop");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmingRewardId, setConfirmingRewardId] = useState<string | null>(
    null,
  );
  const [askingPoints, setAskingPoints] = useState(false);
  const [pointRequestDraft, setPointRequestDraft] = useState<PointRequestDraft>(
    EMPTY_POINT_REQUEST_DRAFT,
  );
  const [pointsDraft, setPointsDraft] =
    useState<PointsDraft>(EMPTY_POINTS_DRAFT);
  const [activity, touched] = useReducer((n: number) => n + 1, 0);

  const rewards = shop.data?.rewards ?? [];
  const waiting = shop.data?.waiting ?? [];
  const pendingPointRequests = pointRequestsQuery.data ?? [];

  const reset = useCallback((next: View) => {
    setView(next);
    setStatus(null);
    setError(null);
    setDraft(null);
    setRemovingId(null);
    setConfirmingRewardId(null);
    setAskingPoints(false);
    setPointRequestDraft(EMPTY_POINT_REQUEST_DRAFT);
    setPointsDraft(EMPTY_POINTS_DRAFT);
  }, []);

  const lock = useCallback(
    (notice: string | null) => reset({ kind: "locked", notice }),
    [reset],
  );

  useEffect(() => {
    if (!isOpen) {
      reset({ kind: "who" });
      setManageTab("shop");
    } else if (lockedMemberId) {
      reset({ kind: "shop", memberId: lockedMemberId });
    } else if (initialMemberId) {
      reset({ kind: "shop", memberId: initialMemberId });
    } else {
      reset({ kind: "who" });
    }
  }, [isOpen, initialMemberId, lockedMemberId, reset]);

  const managing = view.kind === "manage";
  useEffect(() => {
    if (screensaverActive && managing) {
      lock("Locked when the screensaver started.");
    }
  }, [screensaverActive, managing, lock]);

  // The parent's 5-minute unlock ended on this device (another profile chosen,
  // Lock elsewhere, the 5 minutes): managing locks with it.
  useEffect(() => {
    if (managing && !grace) lock(graceEndedBecause);
  }, [managing, grace, graceEndedBecause, lock]);

  // A parent's trusted phone stays unlocked; only a shared screen locks when idle.
  const onOwnPhone = grace?.fromPhone === true;
  // biome-ignore lint/correctness/useExhaustiveDependencies: activity restarts the countdown on every tap or key.
  useEffect(() => {
    if (!managing || onOwnPhone) return;
    const timer = window.setTimeout(
      () =>
        lock("Locked after 2 minutes without a tap. Enter a PIN to carry on."),
      APPROVALS_AUTO_LOCK_MS,
    );
    return () => window.clearTimeout(timer);
  }, [managing, onOwnPhone, activity, lock]);

  // Kids first: the shop is mostly for them.
  const shoppers = [
    ...members.filter((m) => m.role === "KID"),
    ...members.filter((m) => m.role !== "KID"),
  ];

  const forWhom = (reward: Reward) => {
    if (!reward.memberIds?.length) return "Everyone";
    const names = reward.memberIds
      .map((id) => members.find((m) => m.id === id)?.name)
      .filter(Boolean);
    return `For ${names.join(", ")}`;
  };

  const balanceOf = (memberId: string) =>
    points.data?.find((p) => p.memberId === memberId)?.points ?? 0;
  const heldBy = (memberId: string) =>
    waiting
      .filter((r) => r.memberId === memberId)
      .reduce((sum, r) => sum + r.points, 0);

  const renderWho = () => (
    <div className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="mb-3 text-base font-semibold text-foreground">
          Who is choosing?
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {shoppers.map((member) => {
            const held = heldBy(member.id);
            const available = Math.max(0, balanceOf(member.id) - held);
            return (
              <button
                key={member.id}
                type="button"
                aria-label={member.name}
                onClick={() => reset({ kind: "shop", memberId: member.id })}
                className="flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-card p-3 font-medium hover:bg-muted active:scale-[0.97]"
              >
                <MemberAvatar
                  name={member.name}
                  color={member.color}
                  avatarUrl={member.avatarUrl}
                  hat={member.hat}
                  className="h-12 w-12 text-lg"
                />
                <span>{member.name}</span>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <span aria-hidden="true">⭐</span>
                  <span>{pointsText(available)}</span>
                  {held > 0 && <span>({held} waiting)</span>}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full gap-2"
        onClick={() => lock(null)}
      >
        <Settings2 className="h-4 w-4" aria-hidden="true" />
        Manage rewards &amp; points
      </Button>
    </div>
  );

  const renderShop = (memberId: string) => {
    const member = members.find((m) => m.id === memberId);
    const name = member?.name ?? "Someone";
    const held = heldBy(memberId);
    const available = Math.max(0, balanceOf(memberId) - held);
    const mine = waiting.filter((r) => r.memberId === memberId);
    const myPointRequests = pendingPointRequests.filter(
      (r) => r.memberId === memberId,
    );
    const offered = rewards.filter((reward) =>
      isRewardOfferedTo(reward, memberId),
    );
    const affordable = offered.filter((r) => r.points <= available);
    const savingUp = offered.filter((r) => r.points > available);

    const askFor = async (reward: Reward) => {
      setStatus(null);
      setError(null);
      try {
        await ask.mutateAsync({ rewardId: reward.id, memberId });
        setConfirmingRewardId(null);
        setStatus(`Asked for ${reward.title}. A parent will decide.`);
      } catch (e) {
        setError(messageOf(e));
      }
    };

    const sendPointRequest = async () => {
      setStatus(null);
      setError(null);
      const amount = Number(pointRequestDraft.amount);
      const reason = pointRequestDraft.reason.trim();
      if (!Number.isInteger(amount) || amount < 1 || amount > MAX_POINTS) {
        setError("Ask for 1 to 10,000 points.");
        return;
      }
      if (!reason) {
        setError("Tell your parent what you did.");
        return;
      }
      try {
        await submitPointRequest.mutateAsync({
          memberId,
          points: amount,
          reason,
        });
        setPointRequestDraft(EMPTY_POINT_REQUEST_DRAFT);
        setAskingPoints(false);
        setStatus(
          `Asked for ${pointsText(amount)} (${reason}). A parent will decide.`,
        );
      } catch (e) {
        setError(messageOf(e));
      }
    };

    const renderRewardCard = (reward: Reward) => {
      const short = reward.points - available;
      const confirming = confirmingRewardId === reward.id;
      const pct = Math.min(100, Math.round((available / reward.points) * 100));
      return (
        <li
          key={reward.id}
          className="space-y-2 rounded-xl border border-border bg-card p-3"
        >
          <div className="flex items-center gap-3">
            <RewardIcon icon={reward.icon} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-foreground">{reward.title}</p>
              {reward.description && (
                <p className="text-sm text-muted-foreground">
                  {reward.description}
                </p>
              )}
              <p className="text-sm font-medium text-muted-foreground">
                <span aria-hidden="true">⭐ </span>
                {pointsText(reward.points)}
                {short > 0 && (
                  <span className="block text-xs">
                    Needs {short} more point{short === 1 ? "" : "s"}
                  </span>
                )}
              </p>
              {short > 0 && (
                <div className="mt-1.5 flex items-center gap-2">
                  <div
                    className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-valuenow={available}
                    aria-valuemin={0}
                    aria-valuemax={reward.points}
                    aria-label={`${available} of ${reward.points} points toward ${reward.title}`}
                  >
                    <div
                      className="h-full rounded-full bg-primary/70 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {available}/{reward.points}
                  </span>
                </div>
              )}
            </div>
            {!confirming && (
              <Button
                type="button"
                className="min-h-11 shrink-0"
                aria-label={`Ask for ${reward.title}`}
                disabled={short > 0 || ask.isPending}
                onClick={() => {
                  setStatus(null);
                  setError(null);
                  setConfirmingRewardId(reward.id);
                }}
              >
                Ask for it
              </Button>
            )}
          </div>
          {confirming && (
            <div className="space-y-2 rounded-md bg-muted p-3">
              <p className="text-sm font-medium text-foreground">
                Ask a parent for {reward.title} (⭐ {pointsText(reward.points)}
                )?
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 flex-1"
                  onClick={() => setConfirmingRewardId(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="min-h-11 flex-1"
                  aria-label={`Confirm ${reward.title}`}
                  disabled={ask.isPending}
                  onClick={() => askFor(reward)}
                >
                  Yes, ask for it
                </Button>
              </div>
            </div>
          )}
        </li>
      );
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!lockedMemberId ? (
            <Button
              type="button"
              variant="ghost"
              className="h-11 gap-1 px-3"
              onClick={() => reset({ kind: "who" })}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Someone else
            </Button>
          ) : (
            <div />
          )}
          <div className="flex flex-wrap items-center gap-2">
            {lockedMember?.role === "PARENT" && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 gap-1.5"
                onClick={() => lock(null)}
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
                Manage rewards &amp; points
              </Button>
            )}
            <Button
              type="button"
              variant={askingPoints ? "secondary" : "outline"}
              className="min-h-11 gap-1.5"
              onClick={() => {
                setAskingPoints((open) => !open);
                setError(null);
              }}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Ask for points
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {member && (
            <MemberAvatar
              name={member.name}
              color={member.color}
              avatarUrl={member.avatarUrl}
              hat={member.hat}
              className="h-12 w-12 text-lg"
            />
          )}
          <p className="text-lg font-semibold text-foreground">
            <span aria-hidden="true">⭐ </span>
            <span>
              {name} has {pointsText(available)} to spend
              {held > 0 && ` (${held} waiting)`}
            </span>
          </p>
        </div>

        {status && (
          <p
            role="status"
            className="rounded-lg bg-muted px-3 py-2 text-sm font-medium text-foreground"
          >
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        {askingPoints && (
          <section
            aria-label="Ask for points"
            className="space-y-3 rounded-xl border border-primary/40 bg-card p-3"
          >
            <p className="text-sm font-semibold text-foreground">
              Ask a parent for points
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="request-points-amount">How many points</Label>
              <div className="flex flex-wrap items-center gap-2">
                {QUICK_AMOUNTS.map((n) => (
                  <Button
                    key={n}
                    type="button"
                    variant={
                      pointRequestDraft.amount === String(n)
                        ? "default"
                        : "outline"
                    }
                    className="min-h-11 px-3"
                    onClick={() =>
                      setPointRequestDraft({
                        ...pointRequestDraft,
                        amount: String(n),
                      })
                    }
                  >
                    +{n}
                  </Button>
                ))}
                <Input
                  id="request-points-amount"
                  inputMode="numeric"
                  placeholder="Other"
                  value={pointRequestDraft.amount}
                  onChange={(e) =>
                    setPointRequestDraft({
                      ...pointRequestDraft,
                      amount: e.target.value.replace(/\D/g, ""),
                    })
                  }
                  className="h-11 w-24 bg-input text-center"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="request-points-reason">What did you do?</Label>
              <Input
                id="request-points-reason"
                value={pointRequestDraft.reason}
                maxLength={100}
                placeholder="Helped unload groceries"
                onChange={(e) =>
                  setPointRequestDraft({
                    ...pointRequestDraft,
                    reason: e.target.value,
                  })
                }
                className="h-11 bg-input"
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 flex-1"
                onClick={() => {
                  setAskingPoints(false);
                  setPointRequestDraft(EMPTY_POINT_REQUEST_DRAFT);
                  setError(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="min-h-11 flex-1"
                disabled={submitPointRequest.isPending}
                onClick={sendPointRequest}
              >
                Send request
              </Button>
            </div>
          </section>
        )}

        {(mine.length > 0 || myPointRequests.length > 0) && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Waiting for a parent
            </h3>
            <ul aria-label="Waiting for a parent" className="space-y-2">
              {mine.map((redemption) => (
                <li
                  key={redemption.id}
                  className="flex items-center gap-3 rounded-xl border border-dashed border-border p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">
                      {redemption.rewardTitle}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      ⭐ {pointsText(redemption.points)} held
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 shrink-0"
                    aria-label={`Take back ${redemption.rewardTitle}`}
                    disabled={cancel.isPending}
                    onClick={async () => {
                      setStatus(null);
                      setError(null);
                      try {
                        await cancel.mutateAsync({
                          redemptionId: redemption.id,
                          memberId,
                        });
                      } catch (e) {
                        setError(messageOf(e));
                      }
                    }}
                  >
                    Take back
                  </Button>
                </li>
              ))}
              {myPointRequests.map((req) => (
                <li
                  key={req.id}
                  className="flex items-center gap-3 rounded-xl border border-dashed border-border p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">{req.reason}</p>
                    <p className="text-sm text-muted-foreground">
                      ⭐ +{pointsText(req.points)} requested
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 shrink-0"
                    aria-label={`Take back ${req.reason}`}
                    disabled={cancelPointRequest.isPending}
                    onClick={async () => {
                      setStatus(null);
                      setError(null);
                      try {
                        await cancelPointRequest.mutateAsync({
                          requestId: req.id,
                          memberId,
                        });
                      } catch (e) {
                        setError(messageOf(e));
                      }
                    }}
                  >
                    Take back
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {offered.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No rewards yet. A parent can add some with Manage rewards &amp;
            points.
          </p>
        ) : (
          <div className="space-y-4">
            {affordable.length > 0 && (
              <section className="space-y-2">
                {savingUp.length > 0 && (
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    Can get now
                  </h3>
                )}
                <ul aria-label="Rewards" className="space-y-2">
                  {affordable.map(renderRewardCard)}
                </ul>
              </section>
            )}
            {savingUp.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Saving up for
                </h3>
                <ul
                  aria-label={
                    affordable.length > 0 ? "Saving up for" : "Rewards"
                  }
                  className="space-y-2"
                >
                  {savingUp.map(renderRewardCard)}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    );
  };

  const unlock = async (approverMemberId: string, pin: string) => {
    await openManagement.mutateAsync({ approverMemberId, pin });
    reset({
      kind: "manage",
      session: {
        approverMemberId,
        approverName:
          members.find((m) => m.id === approverMemberId)?.name ?? "a parent",
        pin,
      },
    });
  };

  const renderLocked = (notice: string | null) => (
    <div className="space-y-4">
      <Button
        type="button"
        variant="ghost"
        className="h-11 gap-1 px-3"
        onClick={() =>
          reset(
            lockedMemberId
              ? { kind: "shop", memberId: lockedMemberId }
              : { kind: "who" },
          )
        }
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to the shop
      </Button>
      {notice && (
        <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {notice}
        </p>
      )}
      <ParentPinPad
        prompt="Who is changing the rewards?"
        submitLabel="Open"
        opensOnly
        onSubmit={unlock}
      />
    </div>
  );

  // A trusted phone renews its pass while this is open; the newest one counts.
  const passFor = (parent: Session) =>
    grace?.approverMemberId === parent.approverMemberId
      ? grace.pin
      : parent.pin;

  const renderManage = (session: Session) => {
    // A refused PIN (say it was locked from another screen) ends the session.
    const failed = (e: unknown) => {
      if (e instanceof ApiException && e.status === 403) {
        lock(e.message);
        endGrace(e.message);
      } else setError(messageOf(e));
    };

    const save = async () => {
      if (!draft) return;
      setError(null);
      const title = draft.title.trim();
      const value = Number(draft.points);
      if (!title) {
        setError("Give the reward a name.");
        return;
      }
      if (!Number.isInteger(value) || value < 1 || value > MAX_POINTS) {
        setError("A reward costs 1 to 10,000 points.");
        return;
      }
      const body = {
        approverMemberId: session.approverMemberId,
        pin: passFor(session),
        title,
        description: draft.description.trim() || null,
        points: value,
        icon: draft.icon.trim() || null,
        memberIds: draft.memberIds,
      };
      try {
        if (draft.id) await updateReward.mutateAsync({ id: draft.id, ...body });
        else await createReward.mutateAsync(body);
        setStatus(`Saved ${title}.`);
        setDraft(null);
      } catch (e) {
        failed(e);
      }
    };

    const changePoints = async (sign: 1 | -1) => {
      setStatus(null);
      setError(null);
      const amount = Number(pointsDraft.amount);
      const member = members.find((m) => m.id === pointsDraft.memberId);
      if (!member) {
        setError("Choose whose points change.");
        return;
      }
      if (!Number.isInteger(amount) || amount < 1 || amount > MAX_POINTS) {
        setError("Change points by 1 to 10,000.");
        return;
      }
      try {
        const result = await adjustPoints.mutateAsync({
          approverMemberId: session.approverMemberId,
          pin: passFor(session),
          memberId: member.id,
          points: sign * amount,
          reason: pointsDraft.reason.trim() || undefined,
        });
        setStatus(
          `${sign > 0 ? "Gave" : "Took away"} ${member.name} ${pointsText(amount)}. ${member.name} has ${result.data.points} now.`,
        );
        setPointsDraft({ ...pointsDraft, amount: "", reason: "" });
      } catch (e) {
        failed(e);
      }
    };

    const pointsPanel = (
      <section
        aria-labelledby="points-by-hand"
        className="space-y-3 rounded-xl border border-border bg-card p-3"
      >
        <h3
          id="points-by-hand"
          className="text-sm font-semibold uppercase tracking-wider text-muted-foreground"
        >
          Give or take away points
        </h3>
        {/* biome-ignore lint/a11y/useSemanticElements: a row of toggle buttons */}
        <div
          role="group"
          aria-label="Whose points"
          className="flex flex-wrap gap-2"
        >
          {members.map((member) => {
            const pressed = pointsDraft.memberId === member.id;
            const bal = balanceOf(member.id);
            return (
              <button
                key={member.id}
                type="button"
                aria-label={member.name}
                aria-pressed={pressed}
                onClick={() =>
                  setPointsDraft({ ...pointsDraft, memberId: member.id })
                }
                className={cn(
                  "min-h-11 rounded-full px-4 text-sm font-medium",
                  pressed
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-foreground",
                )}
              >
                {member.name} · ⭐ {bal}
              </button>
            );
          })}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="points-amount">How many points</Label>
          <div className="flex flex-wrap items-center gap-2">
            {QUICK_AMOUNTS.map((n) => (
              <Button
                key={n}
                type="button"
                variant={
                  pointsDraft.amount === String(n) ? "default" : "outline"
                }
                className="min-h-11 px-3"
                onClick={() =>
                  setPointsDraft({ ...pointsDraft, amount: String(n) })
                }
              >
                +{n}
              </Button>
            ))}
            <Input
              id="points-amount"
              inputMode="numeric"
              value={pointsDraft.amount}
              onChange={(e) =>
                setPointsDraft({
                  ...pointsDraft,
                  amount: e.target.value.replace(/\D/g, ""),
                })
              }
              className="h-11 w-24 bg-input text-center"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="points-reason">Why (optional)</Label>
          <Input
            id="points-reason"
            value={pointsDraft.reason}
            maxLength={200}
            placeholder="Helped unload groceries"
            onChange={(e) =>
              setPointsDraft({ ...pointsDraft, reason: e.target.value })
            }
            className="h-11 bg-input"
          />
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            className="min-h-11 flex-1"
            disabled={adjustPoints.isPending}
            onClick={() => changePoints(1)}
          >
            Give points
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1"
            disabled={adjustPoints.isPending}
            onClick={() => changePoints(-1)}
          >
            Take away points
          </Button>
        </div>
      </section>
    );

    const step = (delta: number) =>
      setDraft((current) =>
        current
          ? {
              ...current,
              points: String(
                Math.min(
                  MAX_POINTS,
                  Math.max(1, (Number(current.points) || 0) + delta),
                ),
              ),
            }
          : current,
      );

    const form = draft && (
      <div className="space-y-3 rounded-xl border border-primary/40 bg-card p-3">
        <div className="space-y-1">
          <Label htmlFor="reward-title">Reward</Label>
          <Input
            id="reward-title"
            value={draft.title}
            maxLength={60}
            placeholder="30 minutes of screen time"
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            className="bg-input"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="reward-description">Description (optional)</Label>
          <Input
            id="reward-description"
            value={draft.description}
            maxLength={200}
            placeholder="Any day after homework"
            onChange={(e) =>
              setDraft({ ...draft, description: e.target.value })
            }
            className="bg-input"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reward-icon">Icon (optional)</Label>
          <div className="flex flex-wrap items-center gap-1.5">
            {REWARD_ICON_CHOICES.map((choice) => {
              const selected = draft.icon === choice;
              return (
                <button
                  key={choice}
                  type="button"
                  aria-label={`Icon ${choice}`}
                  aria-pressed={selected}
                  onClick={() =>
                    setDraft({ ...draft, icon: selected ? "" : choice })
                  }
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-full border text-xl transition-colors",
                    selected
                      ? "border-primary bg-primary/15"
                      : "border-border bg-muted/40 hover:bg-muted",
                  )}
                >
                  {choice}
                </button>
              );
            })}
            <Input
              id="reward-icon"
              value={draft.icon}
              maxLength={16}
              placeholder="or type one"
              onChange={(e) => setDraft({ ...draft, icon: e.target.value })}
              className="h-10 w-28 bg-input text-base"
            />
          </div>
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: the picker renders its own buttons */}
        <div role="group" aria-label="Who it's for" className="space-y-1">
          <p className="text-sm font-medium text-foreground">Who it's for</p>
          <MemberMultiSelect
            members={members}
            value={draft.memberIds}
            anyoneLabel="Everyone"
            onChange={(memberIds) => setDraft({ ...draft, memberIds })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="reward-points">Points</Label>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-lg"
              aria-label="5 fewer points"
              onClick={() => step(-5)}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <Input
              id="reward-points"
              inputMode="numeric"
              value={draft.points}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  points: e.target.value.replace(/\D/g, ""),
                })
              }
              className="h-11 w-24 bg-input text-center"
            />
            <Button
              type="button"
              variant="outline"
              size="icon-lg"
              aria-label="5 more points"
              onClick={() => step(5)}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 flex-1"
            onClick={() => setDraft(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="min-h-11 flex-1"
            disabled={createReward.isPending || updateReward.isPending}
            onClick={save}
          >
            Save reward
          </Button>
        </div>
      </div>
    );

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-muted-foreground">
            Changing rewards as {session.approverName}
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

        <div
          role="tablist"
          aria-label="Manage rewards"
          className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={manageTab === "shop"}
            onClick={() => setManageTab("shop")}
            className={cn(
              "min-h-11 rounded-lg text-sm font-semibold transition-colors",
              manageTab === "shop"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Shop items
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={manageTab === "points"}
            onClick={() => setManageTab("points")}
            className={cn(
              "min-h-11 rounded-lg text-sm font-semibold transition-colors",
              manageTab === "points"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Points
          </button>
        </div>

        {status && (
          <p
            role="status"
            className="rounded-lg bg-muted px-3 py-2 text-sm font-medium text-foreground"
          >
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        {manageTab === "points" ? (
          pointsPanel
        ) : (
          <>
            {draft && !draft.id && form}
            {!draft && (
              <Button
                type="button"
                className="h-11 w-full gap-2"
                onClick={() =>
                  setDraft({
                    id: null,
                    title: "",
                    description: "",
                    points: "10",
                    icon: "",
                    memberIds: [],
                  })
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add a reward
              </Button>
            )}

            <ul aria-label="Rewards on offer" className="space-y-2">
              {rewards.map((reward) =>
                draft?.id === reward.id ? (
                  <li key={reward.id}>{form}</li>
                ) : (
                  <li
                    key={reward.id}
                    className="space-y-2 rounded-xl border border-border bg-card p-3"
                  >
                    <div className="flex items-center gap-2">
                      <RewardIcon icon={reward.icon} />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-foreground">
                          {reward.title}
                        </p>
                        {reward.description && (
                          <p className="text-sm text-muted-foreground">
                            {reward.description}
                          </p>
                        )}
                        <p className="text-sm text-muted-foreground">
                          <span aria-hidden="true">⭐ </span>
                          <span>{pointsText(reward.points)}</span>
                          <span> · {forWhom(reward)}</span>
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        aria-label={`Edit ${reward.title}`}
                        onClick={() =>
                          setDraft({
                            id: reward.id,
                            title: reward.title,
                            description: reward.description ?? "",
                            points: String(reward.points),
                            icon: reward.icon ?? "",
                            memberIds: reward.memberIds ?? [],
                          })
                        }
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11"
                        aria-label={`Remove ${reward.title}`}
                        onClick={() => setRemovingId(reward.id)}
                      >
                        Remove
                      </Button>
                    </div>
                    {removingId === reward.id && (
                      <div className="space-y-2 rounded-md bg-muted p-3">
                        <p className="text-sm">
                          Remove {reward.title} from the shop? Asks already
                          waiting can still be decided.
                        </p>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            className="min-h-11 flex-1"
                            onClick={() => setRemovingId(null)}
                          >
                            Keep it
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            className="min-h-11 flex-1"
                            disabled={archiveReward.isPending}
                            onClick={async () => {
                              try {
                                await archiveReward.mutateAsync({
                                  id: reward.id,
                                  approverMemberId: session.approverMemberId,
                                  pin: passFor(session),
                                });
                                setRemovingId(null);
                              } catch (e) {
                                failed(e);
                              }
                            }}
                          >
                            Remove reward
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                ),
              )}
            </ul>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 py-2" onPointerDown={touched} onKeyDown={touched}>
      {view.kind === "who" && renderWho()}
      {view.kind === "shop" && renderShop(view.memberId)}
      {view.kind === "locked" && renderLocked(view.notice)}
      {view.kind === "manage" && renderManage(view.session)}
    </div>
  );
}

export function RewardsSheet({
  isOpen,
  onClose,
  initialMemberId,
}: RewardsSheetProps) {
  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Rewards"
      initialHeight="full"
    >
      <RewardsContent isOpen={isOpen} initialMemberId={initialMemberId} />
    </MobileSheet>
  );
}
