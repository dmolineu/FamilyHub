import { useId, useState } from "react";
import {
  useChorePoints,
  useExtendGameSession,
  useFamilyMembers,
  useRewardShop,
} from "@/api";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { Button } from "@/components/ui/button";
import type { GameSession, GameSettings } from "@/lib/types";
import { costOf, lengthsFor, PARENT_LENGTHS } from "./play-time";

interface AddTimePanelProps {
  session: GameSession;
  settings: GameSettings;
  /** The server added the time: the game goes on with this session. */
  onExtended: (session: GameSession) => void;
  /** "I'm done": the game ends. */
  onDone: () => void;
}

/**
 * "Time's up! Add time?" over the paused game (user, 2026-12-14). A kid pays with their
 * own points and needs no PIN; "A parent gives time" asks a parent's PIN and costs the
 * kid nothing; a parent's own game always asks that parent's PIN. Every PIN here is
 * asked fresh, with no 5-minute shortcut, so a kid can't give themselves free time just
 * after a parent approved something.
 */
export function AddTimePanel({
  session,
  settings,
  onExtended,
  onDone,
}: AddTimePanelProps) {
  const headingId = useId();
  const members = useFamilyMembers();
  const points = useChorePoints().data ?? [];
  const waiting = useRewardShop().data?.waiting ?? [];
  const extend = useExtendGameSession();
  const [step, setStep] = useState<
    | { kind: "choose" }
    | { kind: "gift" }
    | { kind: "pin"; minutes: number; gift: boolean }
  >({ kind: "choose" });
  const [error, setError] = useState<string | null>(null);

  const kid = members.find((m) => m.id === session.memberId)?.role === "KID";
  const free =
    (points.find((p) => p.memberId === session.memberId)?.points ?? 0) -
    waiting
      .filter((r) => r.memberId === session.memberId)
      .reduce((sum, r) => sum + r.points, 0);

  const add = async (
    minutes: number,
    approver?: { id: string; pin: string },
  ) => {
    setError(null);
    try {
      const more = await extend.mutateAsync({
        id: session.id,
        request: approver
          ? { minutes, approverMemberId: approver.id, pin: approver.pin }
          : { minutes },
      });
      onExtended(more.data);
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "That didn't go through.";
      // The PIN pad shows its own refusals; anything else shows here.
      if (approver) throw e;
      setError(message);
    }
  };

  const freeLengths = (gift: boolean) => (
    <div className="grid grid-cols-2 gap-3">
      {PARENT_LENGTHS.map((minutes) => (
        <Button
          key={minutes}
          className="min-h-16 flex-col text-lg"
          aria-label={`${minutes} minutes, free`}
          onClick={() => setStep({ kind: "pin", minutes, gift })}
        >
          <span>{minutes} minutes</span>
          <span className="text-sm font-normal opacity-80">free</span>
        </Button>
      ))}
    </div>
  );

  return (
    <section
      aria-labelledby={headingId}
      className="absolute inset-0 z-10 flex items-center justify-center bg-background/85 p-4"
    >
      <div className="w-full max-w-xl space-y-4 rounded-2xl border border-border bg-background p-6 shadow-xl">
        <h2 id={headingId} className="text-4xl font-bold text-foreground">
          Time's up!
        </h2>
        {error && (
          <p role="alert" className="text-lg font-medium text-destructive">
            {error}
          </p>
        )}

        {step.kind === "choose" && (
          <>
            <p className="text-lg text-foreground">
              {kid
                ? `Add time? ${session.memberName} has ${free} points.`
                : "Add time?"}
            </p>
            {kid ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {lengthsFor(settings).map((minutes) => {
                    const cost = costOf(minutes, settings);
                    return (
                      <Button
                        key={minutes}
                        className="min-h-16 flex-col text-lg"
                        aria-label={`${minutes} minutes, ${cost} points`}
                        disabled={cost > free || extend.isPending}
                        onClick={() => add(minutes)}
                      >
                        <span>Add {minutes} minutes</span>
                        <span className="text-sm font-normal opacity-80">
                          {cost} points
                        </span>
                      </Button>
                    );
                  })}
                </div>
                <Button
                  variant="outline"
                  className="min-h-12 w-full text-base"
                  onClick={() => {
                    setError(null);
                    setStep({ kind: "gift" });
                  }}
                >
                  A parent gives time
                </Button>
              </>
            ) : (
              freeLengths(false)
            )}
          </>
        )}

        {step.kind === "gift" && (
          <>
            <p className="text-lg text-foreground">
              How much time for {session.memberName}? Free with a parent's PIN.
            </p>
            {freeLengths(true)}
            <Button
              variant="ghost"
              className="min-h-11"
              onClick={() => setStep({ kind: "choose" })}
            >
              ← Back
            </Button>
          </>
        )}

        {step.kind === "pin" && (
          <>
            <ParentPinPad
              prompt={
                step.gift
                  ? `A parent gives ${session.memberName} ${step.minutes} minutes`
                  : `${session.memberName}'s PIN to add ${step.minutes} minutes`
              }
              submitLabel={`Add ${step.minutes} minutes`}
              memberId={step.gift ? undefined : session.memberId}
              askEveryTime
              onSubmit={(approverId, pin) =>
                add(step.minutes, { id: approverId, pin })
              }
            />
            <Button
              variant="ghost"
              className="min-h-11"
              onClick={() =>
                setStep(step.gift ? { kind: "gift" } : { kind: "choose" })
              }
            >
              ← Back
            </Button>
          </>
        )}

        <Button
          variant="secondary"
          className="min-h-12 w-full text-base"
          onClick={onDone}
        >
          I'm done
        </Button>
      </div>
    </section>
  );
}
