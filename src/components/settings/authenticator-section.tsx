import { lazy, Suspense, useState } from "react";
import {
  useConfirmAuthenticator,
  useFamilyMemberById,
  useFamilyMembers,
  useRemoveAuthenticator,
  useStartAuthenticator,
} from "@/api";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthenticatorSetup } from "@/lib/types";

/** The QR code and its library load only when a parent adds an app. */
const AuthenticatorQrCode = lazy(() => import("./authenticator-qr-code"));

/** Groups a base32 key in fours, the way people copy it into an app. */
function grouped(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(" ") ?? secret;
}

type Step = "idle" | "approve-add" | "show-key" | "approve-remove";

/**
 * A parent's authenticator app, on their own profile (user, 2026-11-30). With
 * it on, the PIN pad also takes a 6-digit code from the app; the PIN keeps
 * working. Adding shows a key to put into the app (Google Authenticator,
 * Microsoft Authenticator, 1Password...), then asks for the code it shows, so
 * the app is proven to have it before it counts. Replacing works the same way
 * and keeps the old app working until the new one is confirmed.
 */
export function AuthenticatorSection({ memberId }: { memberId: string }) {
  const member = useFamilyMemberById(memberId);
  const start = useStartAuthenticator();
  const confirm = useConfirmAuthenticator();
  const remove = useRemoveAuthenticator();
  const [step, setStep] = useState<Step>("idle");
  const [setup, setSetup] = useState<AuthenticatorSetup | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!member || (member.role ?? "PARENT") !== "PARENT") return null;

  const reset = () => {
    setStep("idle");
    setSetup(null);
    setCode("");
    setError(null);
  };

  const turnOn = () => {
    if (!/^\d{6}$/.test(code) || confirm.isPending) {
      setError("Enter the 6 digits the app shows");
      return;
    }
    setError(null);
    confirm.mutate(
      { id: memberId, code },
      {
        onSuccess: reset,
        onError: (failure) => setError(failure.message),
      },
    );
  };

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          Authenticator app: {member.hasAuthenticator ? "on" : "off"}
        </span>
        {member.hasPin && step === "idle" && (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => setStep("approve-add")}
            >
              {member.hasAuthenticator ? "Replace" : "Add an app"}
            </Button>
            {member.hasAuthenticator && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => setStep("approve-remove")}
              >
                Remove the app
              </Button>
            )}
          </div>
        )}
      </div>
      {!member.hasPin && (
        <p className="text-xs text-muted-foreground">
          Set a PIN first. An app's code can then open anything the PIN opens.
        </p>
      )}
      {member.hasPin && step === "idle" && (
        <p className="text-xs text-muted-foreground">
          With an app, a 6-digit code from it opens anything {member.name}'s PIN
          opens. The PIN keeps working.
        </p>
      )}

      {step === "approve-add" && (
        <div className="rounded-lg border border-border p-3">
          <ParentPinPad
            prompt={`Who is adding ${member.name}'s app?`}
            submitLabel="Show the key"
            typedPinOnly
            onSubmit={async (approverMemberId, pin) => {
              const result = await start.mutateAsync({
                id: memberId,
                approverMemberId,
                pin,
              });
              setSetup(result);
              setStep("show-key");
            }}
          />
          <Button
            type="button"
            variant="ghost"
            className="mt-2 min-h-11"
            onClick={reset}
          >
            Cancel
          </Button>
        </div>
      )}

      {step === "show-key" && setup && (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <p className="text-sm text-foreground">
            In the authenticator app, add an account and scan this code:
          </p>
          <Suspense
            fallback={
              <p className="text-sm text-muted-foreground">Loading the code…</p>
            }
          >
            <AuthenticatorQrCode
              uri={setup.otpauthUri}
              label={`QR code for ${member.name}'s app`}
            />
          </Suspense>
          <p className="text-sm text-muted-foreground">
            Or type this key (time based):
          </p>
          <p className="select-all break-all font-mono text-base tracking-wide">
            {grouped(setup.secret)}
          </p>
          <Label htmlFor={`authenticator-code-${memberId}`}>
            Code the app shows
          </Label>
          <Input
            id={`authenticator-code-${memberId}`}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(event) =>
              setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                turnOn();
              }
            }}
            className="w-40 bg-input tracking-[0.3em]"
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              className="min-h-11"
              disabled={confirm.isPending}
              onClick={turnOn}
            >
              Turn on
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              onClick={reset}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {step === "approve-remove" && (
        <div className="rounded-lg border border-border p-3">
          <ParentPinPad
            prompt={`Who is removing ${member.name}'s app?`}
            submitLabel={`Remove ${member.name}'s app`}
            typedPinOnly
            onSubmit={async (approverMemberId, pin) => {
              await remove.mutateAsync({ id: memberId, approverMemberId, pin });
              reset();
            }}
          />
          <Button
            type="button"
            variant="ghost"
            className="mt-2 min-h-11"
            onClick={reset}
          >
            Cancel
          </Button>
        </div>
      )}
    </section>
  );
}

/**
 * Settings → Family: the parents who have an authenticator app, each with a
 * way to remove it. This is how the other parent deals with a lost phone, since
 * a parent's own profile opens only with their own PIN (user, 2026-11-30).
 */
export function AuthenticatorAppsSection() {
  const members = useFamilyMembers();
  const remove = useRemoveAuthenticator();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const withApp = members.filter(
    (member) =>
      (member.role ?? "PARENT") === "PARENT" && member.hasAuthenticator,
  );

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
        Authenticator apps
      </h3>
      {withApp.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No parent has added an authenticator app. A parent adds one on their
          own profile.
        </p>
      )}
      {withApp.map((member) => (
        <div key={member.id} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-foreground">{member.name}</span>
            {removingId !== member.id && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => setRemovingId(member.id)}
              >
                Remove {member.name}'s app
              </Button>
            )}
          </div>
          {removingId === member.id && (
            <div className="rounded-lg border border-border p-3">
              <ParentPinPad
                prompt={`Who is removing ${member.name}'s app?`}
                submitLabel={`Remove ${member.name}'s app`}
                typedPinOnly
                onSubmit={async (approverMemberId, pin) => {
                  await remove.mutateAsync({
                    id: member.id,
                    approverMemberId,
                    pin,
                  });
                  setRemovingId(null);
                }}
              />
              <Button
                type="button"
                variant="ghost"
                className="mt-2 min-h-11"
                onClick={() => setRemovingId(null)}
              >
                Cancel
              </Button>
            </div>
          )}
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        Lost a phone? Remove its app here; the PIN still works.
      </p>
    </section>
  );
}
