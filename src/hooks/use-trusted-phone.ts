import { useEffect, useRef, useState } from "react";
import { ApiException, useFamilyMembers } from "@/api";
import { trustedPhoneService } from "@/api/services/trusted-phone.service";
import { toast } from "@/components/ui/toaster";
import {
  useDeviceOwnerStore,
  useParentGraceStore,
  useTrustedPhoneStore,
} from "@/stores";

/** A new pass is fetched this long before the one in use ends. */
const RENEW_EARLY_MS = 60_000;
/** After the server couldn't be reached, or a pass that came back nearly used up. */
const RETRY_MS = 30_000;

function phoneLabel(): string {
  const agent = navigator.userAgent;
  if (agent.includes("iPhone")) return "iPhone";
  if (agent.includes("iPad")) return "iPad";
  if (agent.includes("Android")) return "Android phone";
  return "Browser";
}

/** The server said no (the phone isn't trusted any more), rather than nothing. */
function isRefused(error: unknown): boolean {
  return (
    error instanceof ApiException &&
    (error.status === 403 || error.status === 404)
  );
}

/**
 * Keeps a parent's own phone unlocked (user, 2026-12-14). The first PIN its owner types on
 * it makes it trusted; from then on this holds a live pass in the parent grace store, which
 * is where every screen already looks before asking for a PIN. Lock pauses it until the next
 * PIN, and choosing someone else (or the shared wall) under "Who uses this device?" ends it.
 */
export function useTrustedPhone(enabled: boolean) {
  const ownerId = useDeviceOwnerStore((s) => s.ownerMemberId);
  const phone = useTrustedPhoneStore((s) => s.phone);
  const paused = useTrustedPhoneStore((s) => s.paused);
  const grace = useParentGraceStore((s) => s.grace);
  const typed = useParentGraceStore((s) => s.typed);
  const ownerName =
    useFamilyMembers().find((member) => member.id === ownerId)?.name ?? null;
  const [retry, setRetry] = useState(0);

  // The owner's PIN: trust the phone with it, or take the trust up again after Lock.
  // Each typed PIN is used once, so removing the phone isn't undone by the same PIN.
  const usedPass = useRef<string | null>(null);
  const typedPass =
    typed && typed.approverMemberId === ownerId && typed.pin.startsWith("pp_")
      ? typed.pin
      : null;
  useEffect(() => {
    if (!enabled || !typedPass || usedPass.current === typedPass) return;
    usedPass.current = typedPass;
    const store = useTrustedPhoneStore.getState();
    if (store.phone?.memberId === ownerId) {
      store.resume();
      return;
    }
    trustedPhoneService.trust(phoneLabel(), typedPass).then(
      (issued) => {
        // The owner may have changed while the server answered.
        if (useDeviceOwnerStore.getState().ownerMemberId !== issued.memberId) {
          trustedPhoneService.remove(issued.id).catch(() => {});
          return;
        }
        useTrustedPhoneStore.getState().trust({
          id: issued.id,
          token: issued.token,
          memberId: issued.memberId,
        });
        toast({
          title: "This phone won't ask for your PIN again",
          description:
            "Only for system changes and deleting photos. Tap Lock in Settings or Approvals before you hand it to a kid.",
        });
      },
      () => {
        // An older server, or no connection: the PIN still holds for 5 minutes.
      },
    );
  }, [enabled, typedPass, ownerId]);

  // Not this parent's phone any more.
  useEffect(() => {
    if (!enabled || !phone || phone.memberId === ownerId) return;
    useTrustedPhoneStore.getState().clear();
    trustedPhoneService
      .remove(phone.id)
      // Not reached: it stays listed in Settings, where a parent can remove it.
      .catch(() => {})
      .finally(() => {
        // After the removal, which needs this pass.
        const state = useParentGraceStore.getState();
        if (state.grace?.fromPhone) {
          state.end("This phone isn't set to you any more. Enter a PIN.");
        }
      });
  }, [enabled, phone, ownerId]);

  // Hold a live pass. Another parent's PIN on this phone is left to run out first.
  const active =
    enabled && phone && !paused && phone.memberId === ownerId ? phone : null;
  const othersGrace =
    grace !== null && active !== null && grace.approverMemberId !== ownerId;
  const passEnds = grace?.fromPhone ? grace.expiresAt : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: retry only runs this again.
  useEffect(() => {
    if (!active || othersGrace || ownerName === null) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let fetching = false;

    const renew = async () => {
      if (fetching) return;
      fetching = true;
      try {
        const pass = await trustedPhoneService.unlock(active.token);
        if (cancelled) return;
        useParentGraceStore.getState().start({
          approverMemberId: active.memberId,
          approverName: ownerName,
          pin: pass.pass,
          expiresAt: Date.parse(pass.expiresAt),
          fromPhone: true,
        });
      } catch (error) {
        if (cancelled) return;
        if (isRefused(error)) {
          useTrustedPhoneStore.getState().clear();
          const state = useParentGraceStore.getState();
          if (state.grace?.fromPhone) {
            state.end(error instanceof Error ? error.message : "");
          }
        } else {
          timer = setTimeout(() => setRetry((n) => n + 1), RETRY_MS);
        }
      } finally {
        fetching = false;
      }
    };

    const renewIfDue = () => {
      clearTimeout(timer);
      const left = passEnds === null ? 0 : passEnds - Date.now();
      if (left <= RENEW_EARLY_MS) void renew();
      else timer = setTimeout(renewIfDue, left - RENEW_EARLY_MS);
    };
    renewIfDue();
    // A phone's timers stop while it sleeps.
    const onVisible = () => {
      if (document.visibilityState === "visible") renewIfDue();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, othersGrace, ownerName, passEnds, retry]);
}
