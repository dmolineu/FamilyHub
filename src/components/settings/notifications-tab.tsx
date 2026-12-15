import { Bell, Mail, Send, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { useFamilyMembers } from "@/api";
import {
  usePushConfig,
  useSendTestAlert,
  useSubscribePush,
  useUnsubscribePush,
  useUpdateMemberNotifications,
} from "@/api/hooks/use-alerts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { useDeviceOwnerStore } from "@/stores";
import { TrustedPhones } from "./trusted-phones";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return window
    .btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function NotificationsTab() {
  const members = useFamilyMembers();
  const ownerMemberId = useDeviceOwnerStore((s) => s.ownerMemberId);
  const setOwnerMemberId = useDeviceOwnerStore((s) => s.setOwnerMemberId);
  const { data: pushConfig } = usePushConfig();
  const subscribePush = useSubscribePush();
  const unsubscribePush = useUnsubscribePush();
  const sendTestAlert = useSendTestAlert();
  const updateMemberNotifications = useUpdateMemberNotifications();

  const [isSubscribed, setIsSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [emailDrafts, setEmailDrafts] = useState<Record<string, string>>({});
  const [ntfyDrafts, setNtfyDrafts] = useState<Record<string, string>>({});

  const pushSupported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  useEffect(() => {
    if (!pushSupported) return;
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setIsSubscribed(Boolean(sub)))
      .catch(() => setIsSubscribed(false));
  }, [pushSupported]);

  const handleToggleDevicePush = async (wantEnabled: boolean) => {
    if (!pushSupported) {
      toast({
        title: "Push notifications are not supported in this browser.",
        variant: "destructive",
      });
      return;
    }
    setPushBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (wantEnabled) {
        if (!pushConfig?.pushEnabled || !pushConfig.vapidPublicKey) {
          toast({
            title: "Server VAPID keys are not configured yet.",
            variant: "destructive",
          });
          return;
        }
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          toast({
            title: "Notification permission was not granted.",
            variant: "destructive",
          });
          return;
        }
        const existing = await reg.pushManager.getSubscription();
        const sub =
          existing ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(
              pushConfig.vapidPublicKey,
            ) as BufferSource,
          }));
        await subscribePush.mutateAsync({
          endpoint: sub.endpoint,
          p256dh: arrayBufferToBase64Url(sub.getKey("p256dh")),
          auth: arrayBufferToBase64Url(sub.getKey("auth")),
          memberId: ownerMemberId,
          deviceLabel: navigator.userAgent.includes("iPhone")
            ? "iPhone PWA"
            : navigator.userAgent.includes("Android")
              ? "Android Phone"
              : "Browser",
        });
        setIsSubscribed(true);
        toast({ title: "Push notifications enabled on this device" });
      } else {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await unsubscribePush.mutateAsync(sub.endpoint);
          await sub.unsubscribe();
        }
        setIsSubscribed(false);
        toast({ title: "Push notifications disabled on this device" });
      }
    } catch (err) {
      toast({
        title:
          err instanceof Error ? err.message : "Could not update push settings",
        variant: "destructive",
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTest = async () => {
    try {
      const res = await sendTestAlert.mutateAsync(ownerMemberId);
      const d = res.data;
      toast({
        title: `Test sent: ${d.pushSent} push, ${d.ntfySent ?? 0} ntfy, ${d.emailSent} email`,
      });
    } catch {
      toast({ title: "Could not send test alert", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Device owner binding ("Who uses this phone?") */}
      <section className="space-y-2 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">
            Who uses this device?
          </h3>
        </div>
        <p className="text-xs text-muted-foreground">
          Bind a phone to its owner so the alert bell and push notifications
          show only what matters to you. Leave on &ldquo;Shared wall&rdquo; for
          the kitchen screen.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            variant={ownerMemberId === null ? "default" : "outline"}
            onClick={() => setOwnerMemberId(null)}
          >
            Shared wall
          </Button>
          {members.map((m) => (
            <Button
              key={m.id}
              type="button"
              size="sm"
              variant={ownerMemberId === m.id ? "default" : "outline"}
              onClick={() => setOwnerMemberId(m.id)}
            >
              {m.name}
            </Button>
          ))}
        </div>
        <TrustedPhones />
      </section>

      {/* 2. Browser / PWA Web Push on this device */}
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">
                Push notifications on this device
              </h3>
            </div>
            <p className="text-xs text-muted-foreground">
              {pushConfig?.pushEnabled
                ? "Works on Android Chrome and iOS Home Screen PWA (no extra app needed)."
                : "Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY on the server to enable Web Push."}
            </p>
          </div>
          <Switch
            checked={isSubscribed}
            disabled={pushBusy || !pushSupported || !pushConfig?.pushEnabled}
            onCheckedChange={(checked) => void handleToggleDevicePush(checked)}
            aria-label="Enable push notifications on this device"
          />
        </div>
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-muted-foreground">
            Active family subscriptions: {pushConfig?.subscriptionCount ?? 0}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={sendTestAlert.isPending}
            onClick={() => void handleSendTest()}
          >
            <Send className="h-3.5 w-3.5" />
            Send test alert
          </Button>
        </div>
      </section>

      {/* 3. Per-member Email & Push channel toggles */}
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">
            Per-person alert channels
          </h3>
        </div>
        <p className="text-xs text-muted-foreground">
          Choose who receives instant Push, ntfy, and/or Gmail SMTP alerts when
          kids submit point requests, finish chores, or ask for rewards.
          {pushConfig?.ntfyDefaultConfigured &&
            " Leaving a personal ntfy URL blank uses the server default topic."}
        </p>

        <div className="divide-y divide-border">
          {members.map((member) => {
            const draftEmail = emailDrafts[member.id] ?? member.email ?? "";
            const emailChanged = draftEmail.trim() !== (member.email ?? "");
            const draftNtfy =
              ntfyDrafts[member.id] ?? member.ntfyTopicUrl ?? "";
            const ntfyChanged =
              draftNtfy.trim() !== (member.ntfyTopicUrl ?? "");
            return (
              <div
                key={member.id}
                className="flex flex-col gap-2 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-sm font-medium text-foreground">
                    {member.name}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      ({member.role === "KID" ? "Kid" : "Parent"})
                    </span>
                  </p>
                  <div className="flex items-center gap-2">
                    <Input
                      type="email"
                      value={draftEmail}
                      onChange={(e) =>
                        setEmailDrafts((prev) => ({
                          ...prev,
                          [member.id]: e.target.value,
                        }))
                      }
                      placeholder="Email for alerts (optional)"
                      className="h-8 max-w-xs text-xs"
                    />
                    {emailChanged && (
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() =>
                          updateMemberNotifications.mutate(
                            {
                              memberId: member.id,
                              email: draftEmail.trim(),
                            },
                            {
                              onSuccess: () =>
                                toast({
                                  title: `Saved email for ${member.name}`,
                                }),
                            },
                          )
                        }
                      >
                        Save
                      </Button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="url"
                      value={draftNtfy}
                      onChange={(e) =>
                        setNtfyDrafts((prev) => ({
                          ...prev,
                          [member.id]: e.target.value,
                        }))
                      }
                      placeholder={
                        pushConfig?.ntfyDefaultConfigured
                          ? "ntfy URL (blank = server default)"
                          : "https://ntfy.sh/familyhub-..."
                      }
                      className="h-8 max-w-xs text-xs"
                    />
                    {ntfyChanged && (
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() =>
                          updateMemberNotifications.mutate(
                            {
                              memberId: member.id,
                              ntfyTopicUrl: draftNtfy.trim(),
                            },
                            {
                              onSuccess: () =>
                                toast({
                                  title: `Saved ntfy topic for ${member.name}`,
                                }),
                              onError: (err) =>
                                toast({
                                  title:
                                    err instanceof Error
                                      ? err.message
                                      : "Invalid ntfy URL",
                                  variant: "destructive",
                                }),
                            },
                          )
                        }
                      >
                        Save
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Push</span>
                    <Switch
                      checked={member.pushAlertsEnabled ?? true}
                      onCheckedChange={(checked) =>
                        updateMemberNotifications.mutate({
                          memberId: member.id,
                          pushAlertsEnabled: checked,
                        })
                      }
                      aria-label={`Push alerts for ${member.name}`}
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>ntfy</span>
                    <Switch
                      checked={member.ntfyAlertsEnabled ?? false}
                      onCheckedChange={(checked) =>
                        updateMemberNotifications.mutate({
                          memberId: member.id,
                          ntfyAlertsEnabled: checked,
                        })
                      }
                      aria-label={`ntfy alerts for ${member.name}`}
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Email</span>
                    <Switch
                      checked={member.emailAlertsEnabled ?? false}
                      onCheckedChange={(checked) =>
                        updateMemberNotifications.mutate({
                          memberId: member.id,
                          emailAlertsEnabled: checked,
                        })
                      }
                      aria-label={`Email alerts for ${member.name}`}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
