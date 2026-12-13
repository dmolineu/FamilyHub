import { Monitor } from "lucide-react";
import { useEffect, useState } from "react";
import {
  type PairingStartResponse,
  pollWallPairing,
  startWallPairing,
} from "@/api/hooks/use-devices";
import { Button } from "@/components/ui/button";
import { AUTH_TOKEN_STORAGE_KEY, FAMILY_STORAGE_KEY } from "@/lib/constants";
import { LoginForm } from "./login-form";

interface LoginFlowProps {
  onStartOnboarding: () => void;
}

export function LoginFlow({ onStartOnboarding }: LoginFlowProps) {
  const [pairing, setPairing] = useState<PairingStartResponse | null>(null);
  const [pairError, setPairError] = useState<string | null>(null);
  const [pairBusy, setPairBusy] = useState(false);

  const beginPair = async () => {
    setPairBusy(true);
    setPairError(null);
    try {
      const started = await startWallPairing("Kitchen Wall");
      setPairing(started);
    } catch {
      setPairError("Could not start pairing. Try signing in with password.");
    } finally {
      setPairBusy(false);
    }
  };

  useEffect(() => {
    if (!pairing) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const res = await pollWallPairing(pairing.pairingId, pairing.code);
        if (!active) return;
        if (res.status === "APPROVED" && res.token && res.family) {
          localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, res.token);
          localStorage.setItem(
            FAMILY_STORAGE_KEY,
            JSON.stringify({ state: { family: res.family }, version: 0 }),
          );
          window.location.reload();
        } else if (res.status === "EXPIRED") {
          setPairError("Pairing code expired. Generate a new code.");
          setPairing(null);
        }
      } catch {
        // Retry next interval
      }
    }, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pairing]);

  if (pairing) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Monitor className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-foreground">
              Pair this wall display
            </h1>
            <p className="text-sm text-muted-foreground">
              On a parent&apos;s phone, open{" "}
              <strong>Settings → Accounts → Pair a wall display</strong> and
              enter:
            </p>
          </div>
          <div
            data-testid="wall-pairing-code"
            className="rounded-xl border border-primary/30 bg-primary/5 py-5 font-mono text-4xl font-bold tracking-widest text-primary"
          >
            {pairing.code}
          </div>
          <p className="text-xs text-muted-foreground">
            Waiting for parent approval…
          </p>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => setPairing(null)}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <LoginForm onSwitchToOnboarding={onStartOnboarding} />
      <div className="fixed bottom-4 left-0 right-0 flex flex-col items-center gap-1 px-4">
        {pairError && <p className="text-xs text-destructive">{pairError}</p>}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pairBusy}
          onClick={() => void beginPair()}
          className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <Monitor className="h-3.5 w-3.5" />
          Pair a wall display with a 6-digit code
        </Button>
      </div>
    </div>
  );
}
