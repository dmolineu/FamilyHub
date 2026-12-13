import {
  Copy,
  KeyRound,
  Laptop,
  Monitor,
  Smartphone,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import {
  useApprovePairing,
  useCreateDevice,
  useDevices,
  useRevokeDevice,
} from "@/api/hooks/use-devices";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";

function DeviceIcon({ type }: { type: string }) {
  if (type === "KIOSK") return <Monitor className="h-4 w-4 text-primary" />;
  if (type === "AUTOMATION")
    return <KeyRound className="h-4 w-4 text-amber-600" />;
  if (type === "PHONE") return <Smartphone className="h-4 w-4 text-primary" />;
  return <Laptop className="h-4 w-4 text-muted-foreground" />;
}

export function DevicesSection() {
  const { data: devices = [] } = useDevices();
  const approvePairing = useApprovePairing();
  const createDevice = useCreateDevice();
  const revokeDevice = useRevokeDevice();

  const [pairCode, setPairCode] = useState("");
  const [pairName, setPairName] = useState("Kitchen Wall");
  const [tokenName, setTokenName] = useState("");
  const [issuedToken, setIssuedToken] = useState<string | null>(null);

  const handleApprovePair = async () => {
    const clean = pairCode.trim();
    if (!clean) return;
    try {
      const res = await approvePairing.mutateAsync({
        code: clean,
        name: pairName.trim() || undefined,
      });
      setPairCode("");
      toast({ title: `Paired ${res.data.name}` });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Could not pair device",
        variant: "destructive",
      });
    }
  };

  const handleCreateAutomation = async () => {
    const clean = tokenName.trim();
    if (!clean) return;
    try {
      const res = await createDevice.mutateAsync({
        name: clean,
        deviceType: "AUTOMATION",
      });
      setIssuedToken(res.data.token);
      setTokenName("");
      toast({ title: `Created token for ${res.data.device.name}` });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Could not create token",
        variant: "destructive",
      });
    }
  };

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Paired Devices
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Pair a kitchen wall display with a 6-digit code (no password on the
          wall), or mint revocable tokens for Home Assistant and scripts.
        </p>
      </div>

      {/* Pair a wall display */}
      <div className="space-y-2 rounded-xl border border-border bg-card p-3.5">
        <p className="text-xs font-semibold text-foreground">
          Pair a wall display
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={pairCode}
            onChange={(e) => setPairCode(e.target.value)}
            placeholder="6-digit code (e.g. 482-917)"
            className="h-9 w-44 font-mono text-xs"
          />
          <Input
            value={pairName}
            onChange={(e) => setPairName(e.target.value)}
            placeholder="Display name"
            className="h-9 max-w-[11rem] text-xs"
          />
          <Button
            type="button"
            size="sm"
            disabled={!pairCode.trim() || approvePairing.isPending}
            onClick={() => void handleApprovePair()}
          >
            Approve
          </Button>
        </div>
      </div>

      {/* Create automation token */}
      <div className="space-y-2 rounded-xl border border-border bg-card p-3.5">
        <p className="text-xs font-semibold text-foreground">
          Generate automation token
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={tokenName}
            onChange={(e) => setTokenName(e.target.value)}
            placeholder="e.g. Home Assistant"
            className="h-9 max-w-xs text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!tokenName.trim() || createDevice.isPending}
            onClick={() => void handleCreateAutomation()}
          >
            Create token
          </Button>
        </div>
        {issuedToken && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs">
            <code className="truncate font-mono text-[11px]">
              {issuedToken}
            </code>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 gap-1 shrink-0"
              onClick={() => {
                void navigator.clipboard?.writeText(issuedToken);
                toast({ title: "Token copied (shown once)" });
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy
            </Button>
          </div>
        )}
      </div>

      {/* Active device tokens */}
      {devices.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {devices.map((d) => (
            <li
              key={d.id}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <DeviceIcon type={d.deviceType} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {d.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {d.deviceType}
                    {d.lastUsedAt
                      ? ` · Active ${new Date(d.lastUsedAt).toLocaleDateString()}`
                      : " · Not used yet"}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                aria-label={`Revoke ${d.name}`}
                onClick={() =>
                  revokeDevice.mutate(d.id, {
                    onSuccess: () => toast({ title: `Revoked ${d.name}` }),
                  })
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
