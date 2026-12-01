import { Lock } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useFamilyMembers } from "@/api";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { useParentSession } from "@/components/chores/parent-session";
import { Button } from "@/components/ui/button";
import type { FamilyMember } from "@/lib/types";
import { PARENT_GRACE_IDLE_MS, useParentGraceStore } from "@/stores";

/** An unlocked screen locks again after this long without a tap or a key. */
export const PARENT_LOCK_IDLE_MS = PARENT_GRACE_IDLE_MS;

interface ParentLockProps {
  /** Whether the screen it guards is open. */
  isOpen: boolean;
  /** Shown above the parents' faces, e.g. "Who is changing settings?" */
  prompt: string;
  /** Told when it locks, so the screen can close dialogs it opened from inside. */
  onLock?: () => void;
  /**
   * Guards one member's own screen (their profile): only their PIN opens it, and a
   * member without a PIN (a kid, or a parent who has not set one) is not asked.
   */
  memberId?: string;
  children: ReactNode;
}

/**
 * Keeps a screen (Settings, a parent's profile) behind a parent's face and PIN
 * (or app code), on every device, so a kid at the wall or on a tablet cannot
 * change it. The server checks the PIN, with the same tries and lockout as
 * approving chores.
 *
 * Unlocking holds for the whole device, not just this screen: for 5 minutes no
 * screen asks again, so closing Settings and opening it again does not ask
 * (user, 2026-12-01). It ends sooner after 2 minutes without a tap, when the
 * screensaver starts, when another person's profile is chosen, or when a parent
 * taps Lock (see the parent grace store). Steps inside that need a PIN again
 * (moving the photos, say) go ahead as the parent who unlocked.
 *
 * Until some parent has set a PIN it cannot lock, and says so: otherwise nobody
 * could open the settings to set one up.
 */
export function ParentLock({
  isOpen,
  prompt,
  onLock,
  memberId,
  children,
}: ParentLockProps) {
  const members = useFamilyMembers();
  const endGrace = useParentGraceStore((state) => state.end);
  const endedBecause = useParentGraceStore((state) => state.endedBecause);
  const outer = useParentSession();
  // A parent's own profile opens only for that parent.
  const session =
    outer && (!memberId || outer.approverMemberId === memberId) ? outer : null;

  // Tell the screen when it locks while open, so it can close what it opened.
  const onLockRef = useRef(onLock);
  onLockRef.current = onLock;
  const wasUnlocked = useRef(false);
  useEffect(() => {
    if (isOpen && wasUnlocked.current && !session) onLockRef.current?.();
    wasUnlocked.current = isOpen && session !== null;
  }, [isOpen, session]);

  const hasParentPin = (member: FamilyMember) =>
    (member.role ?? "PARENT") === "PARENT" && !!member.hasPin;
  const memberHasPin = members.some(
    (member) => member.id === memberId && hasParentPin(member),
  );
  // For one member, whether to ask is settled each time the screen opens: a
  // parent who sets their first PIN on their profile is not locked out mid-edit.
  const [asksMember, setAsksMember] = useState<boolean | null>(null);
  if (memberId && isOpen && asksMember === null) setAsksMember(memberHasPin);
  if (!isOpen && asksMember !== null) setAsksMember(null);

  if (memberId && !(asksMember ?? memberHasPin)) return <>{children}</>;

  const anyParentPin = members.some(hasParentPin);
  if (!anyParentPin) {
    return (
      <>
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          No parent has set a PIN yet, so anyone can change these. Set one on
          your profile (open your name in the menu) to lock them.
        </p>
        {children}
      </>
    );
  }

  if (!session) {
    // The pad unlocks with the server and starts the 5 minutes itself; there
    // is nothing more to do here once it has.
    return (
      <div className="space-y-4 py-4">
        {endedBecause && (
          <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {endedBecause}
          </p>
        )}
        <ParentPinPad
          prompt={prompt}
          submitLabel="Unlock"
          onSubmit={async () => {}}
          memberId={memberId}
        />
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2 pt-4">
        <p className="text-sm font-medium text-muted-foreground">
          Unlocked by {session.approverName}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11"
          onClick={() => endGrace(null)}
        >
          <Lock className="h-4 w-4" aria-hidden="true" />
          Lock
        </Button>
      </div>
      {children}
    </>
  );
}
