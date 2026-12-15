import { Delete } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFamilyMembers, useParentUnlock } from "@/api";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { memberColor } from "@/lib/member-color";
import type { FamilyMember } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PARENT_GRACE_MS, useParentGraceStore } from "@/stores";
import { useParentSession } from "./parent-session";

interface ParentPinPadProps {
  /** Shown above the parents' faces, e.g. "Who is approving?" */
  prompt: string;
  /** Label of the button that sends the PIN, e.g. "Approve 2 chores". */
  submitLabel: string;
  /**
   * Does the step, once the server has unlocked the parent. Gets the server's
   * pass in place of the PIN (or the PIN, from an older server). Rejects with
   * an Error whose message is shown.
   */
  onSubmit: (approverMemberId: string, pin: string) => Promise<unknown>;
  /** Only this parent may answer: the pad starts on their PIN and offers nobody else. */
  memberId?: string;
  /**
   * Always ask for the PIN, even within a parent's 5 minutes on this device.
   * For a parent's own free game, so a kid can't start one as them just after
   * they approved something (user, 2026-12-09). Their own trusted phone is
   * theirs alone, so it isn't asked there, unless `typedPinOnly` says so too.
   */
  askEveryTime?: boolean;
  /**
   * A trusted phone's own unlock won't do: one of the few steps that still want
   * a PIN there (authenticator apps, deleting photos). The server refuses it too.
   */
  typedPinOnly?: boolean;
  /**
   * The step only opens a screen, so a trusted phone does it by itself instead
   * of showing a button for it.
   */
  opensOnly?: boolean;
}

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
/** Every PIN is this long, so the last digit can send it without a button. */
const PIN_LENGTH = 4;
/** An authenticator app's code is this long. */
const CODE_LENGTH = 6;

/** A refusal that more digits cannot fix: the parent is locked out for now. */
function isLockedOut(message: string): boolean {
  return /locked/i.test(message);
}

/** The server no longer takes the pass: the parent must unlock again. */
function hasUnlockEnded(message: string): boolean {
  return /unlock has ended/i.test(message);
}

function isParent(member: FamilyMember): boolean {
  // Caches from before roles existed carry no role; those members are parents.
  return (member.role ?? "PARENT") === "PARENT";
}

/** A field that takes typing itself: keys pressed there are left to it. */
function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

function namesList(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * Face first, then PIN. Each parent has their own PIN and their own lockout,
 * so the parent says who they are before typing it. Every PIN is four digits,
 * and the fourth sends it, so nobody has to press the button; it stays to say
 * what the PIN will do and that it is being checked.
 *
 * The pad unlocks with the server first, then does the step with the pass the
 * server gives, and keeps that parent unlocked on this device for 5 minutes
 * (user, 2026-12-01). A parent with an authenticator app may type its 6-digit
 * code instead: the 4th digit is still checked as a PIN at once, and when that
 * is not their PIN the digits stay and the 6th checks them as a code. That
 * first check costs one of their tries, which the right code clears. The keypad suits the wall;
 * on a laptop the PIN can be typed straight away (digits, Backspace, Enter),
 * without clicking into the field: focusing the field for that would open the
 * on-screen keyboard over the keypad on the wall and on phones. The PIN lives
 * only in this component's state and is cleared after a refusal.
 *
 * Within 5 minutes of a parent unlocking on this device it asks nothing new: it
 * goes ahead as that parent, and asks only if the server refuses. "Not Mom?"
 * ends that and shows the faces. Given a `memberId` (a parent's own profile),
 * only that parent's PIN will do. `askEveryTime` turns the 5 minutes off here.
 * A parent's trusted phone is always unlocked as them (`useTrustedPhone`), so there
 * the pad asks only for `typedPinOnly` steps.
 */
export function ParentPinPad({
  prompt,
  submitLabel,
  onSubmit,
  memberId,
  askEveryTime = false,
  typedPinOnly = false,
  opensOnly = false,
}: ParentPinPadProps) {
  const members = useFamilyMembers();
  const unlock = useParentUnlock();
  const startGrace = useParentGraceStore((state) => state.start);
  const endGrace = useParentGraceStore((state) => state.end);
  const parents = members.filter(
    (member) => isParent(member) && (!memberId || member.id === memberId),
  );
  const ready = parents.filter((member) => member.hasPin);
  const withoutPin = parents.filter((member) => !member.hasPin);
  const [chosenId, setChosenId] = useState<string | null>(memberId ?? null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  // A parent with an app typed 4 digits that were not their PIN: the server's
  // answer, shown softly while they type the rest of the code.
  const [notPin, setNotPin] = useState<string | null>(null);
  const [isChecking, setChecking] = useState(false);
  // State lags a render behind; this stops an Enter or a fast key from sending
  // the same PIN twice, which would count against the parent's tries.
  const checking = useRef(false);
  // Another parent's unlock does not stand in for the one parent asked for.
  const unlockedAs = useParentSession();
  const typed = useParentGraceStore((state) => state.typed);
  const typedStillHolds = typed !== null && typed.expiresAt > Date.now();
  const outerSession =
    typedPinOnly && unlockedAs?.fromPhone
      ? typedStillHolds
        ? typed
        : null
      : unlockedAs;
  const session =
    (askEveryTime && !outerSession?.fromPhone) ||
    (memberId && outerSession?.approverMemberId !== memberId)
      ? null
      : outerSession;
  const [askAgain, setAskAgain] = useState(false);
  // This pad's own PIN started the 5 minutes: it stays on its keypad (showing
  // "Checking…" or the step's error) rather than turning into "Going ahead".
  const [unlockedHere, setUnlockedHere] = useState(false);
  const goesAhead = session !== null && !askAgain && !unlockedHere;
  const chosen = ready.find((member) => member.id === chosenId) ?? null;
  const askingForPin = chosen !== null && !goesAhead;
  const hasApp = !!chosen?.hasAuthenticator;
  const maxLength = hasApp ? CODE_LENGTH : PIN_LENGTH;
  const fieldLabel = chosen
    ? `${chosen.name}'s ${hasApp ? "PIN or app code" : "PIN"}`
    : "";

  const append = (digit: string) => {
    if (checking.current) return;
    setError(null);
    setPin((current) => (current + digit).slice(0, maxLength));
  };

  const removeLast = () => {
    if (checking.current) return;
    setPin((current) => current.slice(0, -1));
  };

  const isComplete = (value: string) =>
    value.length === PIN_LENGTH || (hasApp && value.length === CODE_LENGTH);

  const submit = async () => {
    if (!chosen || !isComplete(pin) || checking.current) return;
    checking.current = true;
    setChecking(true);
    setError(null);
    const typed = pin;
    let unlocked = false;
    try {
      const pass = await unlock.mutateAsync({
        approverMemberId: chosen.id,
        pin: typed,
      });
      unlocked = true;
      setUnlockedHere(true);
      const proof = pass?.pass ?? typed;
      const passEnds = pass ? Date.parse(pass.expiresAt) : Number.NaN;
      startGrace({
        approverMemberId: chosen.id,
        approverName: chosen.name,
        pin: proof,
        expiresAt: Math.min(
          Number.isNaN(passEnds) ? Number.POSITIVE_INFINITY : passEnds,
          Date.now() + PARENT_GRACE_MS,
        ),
      });
      setNotPin(null);
      await onSubmit(chosen.id, proof);
      // Sent: a habitual Enter, or the pad lingering on screen, must not send
      // it again (twice could mean redeeming a reward twice).
      setPin("");
    } catch (caught) {
      const message =
        caught instanceof Error && caught.message
          ? caught.message
          : "That didn't work. Try again.";
      if (
        !unlocked &&
        hasApp &&
        typed.length === PIN_LENGTH &&
        !isLockedOut(message)
      ) {
        // Maybe the start of an app code: keep the digits for the last two.
        setNotPin(message);
      } else {
        setNotPin(null);
        setError(message);
        setPin("");
      }
    } finally {
      checking.current = false;
      setChecking(false);
    }
  };

  // A complete PIN (or code) is checked at once, however its last digit
  // arrived (keypad, keyboard or the phone's own keyboard). A refused one is
  // cleared, so the next digits are checked afresh.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a newly complete PIN starts the check, not a new submit function.
  useEffect(() => {
    if (!askingForPin) return;
    if (pin.length < PIN_LENGTH) setNotPin(null);
    if (pin.length === PIN_LENGTH && notPin === null) void submit();
    if (pin.length === CODE_LENGTH && hasApp) void submit();
  }, [pin, askingForPin]);

  // Keys typed anywhere but another text field reach the pad. Re-armed on every
  // render so Enter always sends the PIN as it stands.
  useEffect(() => {
    if (!askingForPin) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;
      if (event.altKey || isTextField(event.target)) return;
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        append(event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        removeLast();
      } else if (event.key === "Enter") {
        // Enter on another button ("Not Mom?") is that button's; on the keypad's
        // own keys (focused after a click) it sends rather than repeating a digit.
        const target = event.target as HTMLElement | null;
        const onOtherControl =
          target?.closest("button, a, [role='button']") &&
          !target.closest("[data-pin-key]");
        if (onOtherControl) return;
        event.preventDefault();
        void submit();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const goAhead = async () => {
    if (!session || isChecking) return;
    setChecking(true);
    setError(null);
    try {
      await onSubmit(session.approverMemberId, session.pin);
    } catch (caught) {
      const message =
        caught instanceof Error && caught.message
          ? caught.message
          : "That didn't work. Enter a PIN.";
      setError(message);
      if (hasUnlockEnded(message)) {
        // The pass is no good any more on any screen; a lock around this
        // pad shows the server's reason.
        endGrace(message);
        setChosenId(memberId ?? null);
      }
      setAskAgain(true);
    } finally {
      setChecking(false);
    }
  };

  // Not twice, also when the phone renews its pass while this is showing.
  const openedItself = useRef(false);
  const opensItself = opensOnly && goesAhead && !!session?.fromPhone;
  // biome-ignore lint/correctness/useExhaustiveDependencies: being unlocked opens it, not a new goAhead function.
  useEffect(() => {
    if (!opensItself || openedItself.current) return;
    openedItself.current = true;
    void goAhead();
  }, [opensItself]);

  if (opensItself) {
    return <p className="text-sm text-muted-foreground">Opening…</p>;
  }

  if (session && goesAhead) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {session.fromPhone
              ? `As ${session.approverName}, on this phone.`
              : `Going ahead as ${session.approverName}, who unlocked in the last 5 minutes.`}
          </p>
          {!memberId && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 shrink-0"
              onClick={() => {
                // Someone else at the screen: forget the parent everywhere.
                endGrace(null);
                setChosenId(null);
                setPin("");
                setError(null);
              }}
            >
              Not {session.approverName}?
            </Button>
          )}
        </div>
        <Button
          type="button"
          className="h-12 w-full"
          disabled={isChecking}
          onClick={() => void goAhead()}
        >
          {isChecking ? "Checking…" : submitLabel}
        </Button>
      </div>
    );
  }

  if (!chosen) {
    if (ready.length === 0) {
      return (
        <p className="text-sm text-muted-foreground">
          No parent has set a PIN yet. A parent can set one on their profile:
          tap their name in the menu.
        </p>
      );
    }
    return (
      <div className="space-y-3">
        <p className="text-sm font-medium text-foreground">{prompt}</p>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          {ready.map((parent) => {
            const colors = memberColor(parent.color);
            return (
              <button
                key={parent.id}
                type="button"
                onClick={() => {
                  setChosenId(parent.id);
                  setPin("");
                  setError(null);
                  setNotPin(null);
                }}
                className={cn(
                  "flex min-h-14 items-center gap-3 rounded-full py-2 pr-5 pl-2 text-base font-semibold transition-opacity hover:opacity-80",
                  colors?.light,
                  colors?.text,
                )}
              >
                <MemberAvatar
                  name={parent.name}
                  color={parent.color}
                  avatarUrl={parent.avatarUrl}
                  hat={parent.hat}
                  className="h-11 w-11 text-base font-normal"
                />
                {parent.name}
              </button>
            );
          })}
        </div>
        {withoutPin.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {namesList(withoutPin.map((member) => member.name))}{" "}
            {withoutPin.length === 1 ? "hasn't" : "haven't"} set a PIN yet.
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      className="mx-auto max-w-xs space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="parent-pin" className="text-base">
          {fieldLabel}
        </Label>
        {!memberId && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11"
            onClick={() => {
              setChosenId(null);
              setPin("");
              setError(null);
              setNotPin(null);
            }}
          >
            Not {chosen.name}?
          </Button>
        )}
      </div>
      <Input
        id="parent-pin"
        type="password"
        inputMode="numeric"
        // Not a saved password: keeps password managers from filling the
        // family's sign-in password in here (they ignore "off").
        autoComplete="one-time-code"
        maxLength={maxLength}
        value={pin}
        onChange={(event) => {
          if (checking.current) return;
          setError(null);
          setPin(event.target.value.replace(/\D/g, "").slice(0, maxLength));
        }}
        className="h-12 bg-input text-center text-2xl tracking-[0.5em]"
        aria-invalid={error ? true : undefined}
      />
      <div className="grid grid-cols-3 gap-2">
        {DIGITS.map((digit) => (
          <Button
            key={digit}
            type="button"
            variant="outline"
            data-pin-key=""
            className="h-14 text-xl font-semibold"
            onClick={() => append(digit)}
          >
            {digit}
          </Button>
        ))}
        <span aria-hidden="true" />
        <Button
          type="button"
          variant="outline"
          data-pin-key=""
          className="h-14 text-xl font-semibold"
          onClick={() => append("0")}
        >
          0
        </Button>
        <Button
          type="button"
          variant="ghost"
          data-pin-key=""
          className="h-14"
          aria-label="Delete last digit"
          onClick={removeLast}
        >
          <Delete className="h-5 w-5" />
        </Button>
      </div>
      {notPin && !error && (
        <p className="text-sm text-muted-foreground">
          {notPin} If it's a code from your app, keep typing.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        className="h-12 w-full"
        disabled={
          !isComplete(pin) ||
          (notPin !== null && pin.length === PIN_LENGTH) ||
          isChecking
        }
      >
        {isChecking ? "Checking…" : submitLabel}
      </Button>
    </form>
  );
}

export type { ParentPinPadProps };
