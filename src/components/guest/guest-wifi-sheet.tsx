import { Wifi } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MobileSheet } from "@/components/ui/mobile-sheet";

const AuthenticatorQrCode = lazy(
  () => import("@/components/settings/authenticator-qr-code"),
);

const STORAGE_KEY = "family-hub-guest-wifi";

interface GuestWifiData {
  ssid: string;
  password: string;
  caregiverNotes: string;
}

function loadGuestData(): GuestWifiData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as GuestWifiData;
  } catch {
    // Ignore storage errors
  }
  return { ssid: "", password: "", caregiverNotes: "" };
}

function escapeWifi(value: string): string {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

export function GuestWifiSheet({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [data, setData] = useState<GuestWifiData>(() => loadGuestData());
  const [editing, setEditing] = useState(() => !loadGuestData().ssid);

  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore
    }
    setEditing(false);
  };

  const wifiUri = data.ssid
    ? `WIFI:T:WPA;S:${escapeWifi(data.ssid)};P:${escapeWifi(data.password)};;`
    : "";

  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Guest Wi-Fi & Caregiver Info"
      initialHeight="half"
    >
      <div className="space-y-4 pb-4">
        {editing ? (
          <div className="space-y-3">
            <Input
              value={data.ssid}
              onChange={(e) => setData((d) => ({ ...d, ssid: e.target.value }))}
              placeholder="Guest Wi-Fi network name (SSID)"
            />
            <Input
              value={data.password}
              onChange={(e) =>
                setData((d) => ({ ...d, password: e.target.value }))
              }
              placeholder="Guest Wi-Fi password"
            />
            <textarea
              value={data.caregiverNotes}
              onChange={(e) =>
                setData((d) => ({ ...d, caregiverNotes: e.target.value }))
              }
              placeholder="Caregiver notes (pediatrician, emergency contacts, bedtime routine...)"
              rows={4}
              className="w-full rounded-md border border-input bg-input p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
              <Button type="button" onClick={save}>
                Save
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-center">
            {wifiUri ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Wifi className="h-4 w-4 text-primary" />
                  <span>{data.ssid}</span>
                </div>
                <Suspense fallback={<div className="h-48 w-48" />}>
                  <AuthenticatorQrCode
                    uri={wifiUri}
                    label={`Guest Wi-Fi QR code for ${data.ssid}`}
                  />
                </Suspense>
                <p className="text-xs text-muted-foreground">
                  Scan with your phone camera to join Guest Wi-Fi
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No Guest Wi-Fi set up yet.
              </p>
            )}

            {data.caregiverNotes && (
              <div className="rounded-xl border border-border bg-muted/40 p-3.5 text-left">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Caregiver Notes
                </p>
                <p className="whitespace-pre-wrap text-sm text-foreground">
                  {data.caregiverNotes}
                </p>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditing(true)}
            >
              Edit Guest Wi-Fi &amp; Notes
            </Button>
          </div>
        )}
      </div>
    </MobileSheet>
  );
}
