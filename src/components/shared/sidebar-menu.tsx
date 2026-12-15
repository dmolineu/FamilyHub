import {
  BarChart3,
  LogOut,
  MessageSquare,
  Moon,
  Power,
  Radar,
  Settings,
  Wifi,
  X,
} from "lucide-react";
import { Fragment, lazy, Suspense, useEffect, useState } from "react";
import { useFamilyMembers, useFamilyName, useLogout } from "@/api";
import { useObservatoryConfig } from "@/api/hooks/use-devices";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SideSheet } from "@/components/ui/side-sheet";
import { useBackHandler, usePressable } from "@/hooks";
import { useShowMemberTheme } from "@/hooks/use-member-theme";
import { sleepScreen } from "@/lib/games-agent";
import { cn } from "@/lib/utils";
import { OptionalChunkBoundary } from "./lazy-module";

// The settings sheet carries the family's whole configuration surface
// (timezone, weather, looks and theme packs, backup/restore) and is only
// opened from this menu, so it is code-split out of the entry chunk the
// bundle budget guards. It stays mounted while closed, so its open/close
// animations and in-sheet state are unchanged; the chunk simply loads right
// after boot instead of inside it.
const SettingsSheet = lazy(() =>
  import("@/components/settings/settings-sheet").then((m) => ({
    default: m.SettingsSheet,
  })),
);
// Sending a message to the wall is opened only from here; split out like the
// profile and mounted on first open.
const WallMessageSheet = lazy(() =>
  import("@/components/messages/wall-message-sheet").then((m) => ({
    default: m.WallMessageSheet,
  })),
);
// A member's profile (with the parent/kid and PIN controls) is opened only from
// here too, so it is split out the same way; it mounts on first open.
const MemberProfileModal = lazy(() =>
  import("@/components/settings/member-profile-modal").then((m) => ({
    default: m.MemberProfileModal,
  })),
);
const ParentPinPad = lazy(() =>
  import("@/components/chores/parent-pin-pad").then((m) => ({
    default: m.ParentPinPad,
  })),
);
const ObservatoryOverlay = lazy(() =>
  import("@/components/observatory/observatory-overlay").then((m) => ({
    default: m.ObservatoryOverlay,
  })),
);
const GuestWifiSheet = lazy(() =>
  import("@/components/guest/guest-wifi-sheet").then((m) => ({
    default: m.GuestWifiSheet,
  })),
);
// Turning the wall off is wall-only and rare, so its dialog loads on first use.
const PowerOffDialog = lazy(() =>
  import("@/components/shared/power-off-dialog").then((m) => ({
    default: m.PowerOffDialog,
  })),
);
const CreatePollSheet = lazy(() =>
  import("@/components/home/components/create-poll-sheet").then((m) => ({
    default: m.CreatePollSheet,
  })),
);

import { useAppStore, useParentGraceStore } from "@/stores";
import { useDisplayStore } from "@/stores/display-store";
import { InstallAppRow } from "./install-app-row";
import { useScreenHelper } from "./use-screen-helper";

export function SidebarMenu() {
  const isOpen = useAppStore((state) => state.isSidebarOpen);
  const closeSidebar = useAppStore((state) => state.closeSidebar);

  const familyName = useFamilyName();
  const familyMembers = useFamilyMembers();
  const showMemberTheme = useShowMemberTheme();
  const logout = useLogout();
  const isWall = useDisplayStore((s) => s.mode === "wall");
  const grace = useParentGraceStore((s) => s.grace);
  const anyParentHasPin = familyMembers.some(
    (m) => (m.role ?? "PARENT") === "PARENT" && m.hasPin,
  );
  const needsPinToSignOut = isWall && anyParentHasPin && !grace;

  const { data: observatory } = useObservatoryConfig();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMessageOpen, setIsMessageOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [showObservatoryPin, setShowObservatoryPin] = useState(false);
  const [showObservatory, setShowObservatory] = useState(false);
  const [showGuestWifi, setShowGuestWifi] = useState(false);
  const [showCreatePoll, setShowCreatePoll] = useState(false);
  const [showPowerOff, setShowPowerOff] = useState(false);
  const canPowerOff = useScreenHelper();
  useBackHandler(showSignOutConfirm, () => setShowSignOutConfirm(false));
  useBackHandler(showObservatory, () => setShowObservatory(false));

  useEffect(() => {
    if (isOpen) {
      const autoOpenMemberId = sessionStorage.getItem("open-member-profile");
      if (autoOpenMemberId) {
        sessionStorage.removeItem("open-member-profile");
        setSelectedMemberId(autoOpenMemberId);
      }
    }
  }, [isOpen]);

  const pressable = usePressable();

  const menuItems = [
    {
      icon: MessageSquare,
      label: "Message the wall",
      action: () => setIsMessageOpen(true),
    },
    {
      icon: BarChart3,
      label: "Start a family poll",
      action: () => {
        closeSidebar();
        setShowCreatePoll(true);
      },
    },
    {
      icon: Wifi,
      label: "Guest Wi-Fi & Caregiver",
      action: () => {
        closeSidebar();
        setShowGuestWifi(true);
      },
    },
    ...(observatory?.enabled
      ? [
          {
            icon: Radar,
            label: "Home Lab Observatory",
            action: () => {
              closeSidebar();
              if (anyParentHasPin && !grace) {
                setShowObservatoryPin(true);
              } else {
                setShowObservatory(true);
              }
            },
          },
        ]
      : []),
    {
      icon: Settings,
      label: "Settings",
      action: () => setIsSettingsOpen(true),
    },
    {
      icon: LogOut,
      label: "Sign Out",
      action: () => setShowSignOutConfirm(true),
    },
    // Sleep, then the wall's Power button, moved here from the bottom of the rail
    // (user, 2026-12-13). The last rows, and only where the Pi's helper answers.
    // Sleep darkens the screen at once instead of after the hour-long idle timer.
    ...(canPowerOff
      ? [
          {
            icon: Moon,
            label: "Sleep",
            action: () => {
              closeSidebar();
              sleepScreen().catch((error: unknown) =>
                console.warn("[wall] sleep failed", error),
              );
            },
          },
          {
            icon: Power,
            label: "Power",
            action: () => {
              closeSidebar();
              setShowPowerOff(true);
            },
          },
        ]
      : []),
  ];

  return (
    <>
      <SideSheet
        open={isOpen}
        onOpenChange={(open) => !open && closeSidebar()}
        title="Menu"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              {familyName || "Family Hub"}
            </h2>
            <p className="text-sm text-muted-foreground">Menu</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close menu"
            onClick={closeSidebar}
            className="h-11 w-11"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Family Members */}
        <div className="p-4 border-b border-border">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            Family Members
          </h3>
          <div className="space-y-2">
            {familyMembers.length > 0 ? (
              familyMembers.map((member) => {
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setSelectedMemberId(member.id)}
                    onPointerDown={pressable.onPointerDown}
                    className={cn(
                      "w-full min-h-11 flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted transition-colors",
                      pressable.className,
                    )}
                  >
                    <MemberAvatar
                      name={member.name}
                      color={member.color}
                      avatarUrl={member.avatarUrl}
                      hat={member.hat}
                      className="h-8 w-8 text-sm"
                    />
                    <span className="text-sm font-medium text-foreground">
                      {member.name}
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="text-sm text-muted-foreground px-3">
                No family members yet
              </p>
            )}
          </div>
        </div>

        {/* Menu Items */}
        <nav className="flex-1 p-4">
          <div className="space-y-1">
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <Fragment key={item.label}>
                  {/* Install app sits just above Sign Out (hidden when installed). */}
                  {item.label === "Sign Out" && <InstallAppRow />}
                  <button
                    type="button"
                    onClick={item.action}
                    onPointerDown={pressable.onPointerDown}
                    className={cn(
                      "w-full min-h-11 flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors text-muted-foreground hover:bg-muted hover:text-foreground",
                      pressable.className,
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {item.label}
                  </button>
                </Fragment>
              );
            })}
          </div>
        </nav>

        {/* Version */}
        <div className="border-t border-border px-6 py-4">
          <p className="text-xs text-muted-foreground">v{__APP_VERSION__}</p>
        </div>
      </SideSheet>

      {isMessageOpen && (
        <OptionalChunkBoundary>
          <Suspense fallback={null}>
            <WallMessageSheet
              isOpen={isMessageOpen}
              onClose={() => setIsMessageOpen(false)}
            />
          </Suspense>
        </OptionalChunkBoundary>
      )}

      {/* Settings sheet (code-split, see above) */}
      <OptionalChunkBoundary>
        <Suspense fallback={null}>
          <SettingsSheet
            open={isSettingsOpen}
            onOpenChange={setIsSettingsOpen}
          />
        </Suspense>
      </OptionalChunkBoundary>

      {/* Member Profile Modal */}
      {selectedMemberId && (
        <OptionalChunkBoundary>
          <Suspense fallback={null}>
            <MemberProfileModal
              open={!!selectedMemberId}
              onOpenChange={(open) => !open && setSelectedMemberId(null)}
              memberId={selectedMemberId}
              // Tapping a name also shows that person's own theme on this screen.
              onShown={() => {
                const member = familyMembers.find(
                  (candidate) => candidate.id === selectedMemberId,
                );
                if (member) void showMemberTheme(member);
              }}
            />
          </Suspense>
        </OptionalChunkBoundary>
      )}

      {/* Sign Out Confirmation */}
      <Dialog open={showSignOutConfirm} onOpenChange={setShowSignOutConfirm}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Sign out?</DialogTitle>
            <DialogDescription>
              You'll need your family username and password to sign back in.
            </DialogDescription>
          </DialogHeader>
          {needsPinToSignOut ? (
            <div className="space-y-3 pt-2">
              <Suspense fallback={null}>
                <ParentPinPad
                  prompt="Who is signing out the wall?"
                  submitLabel="Sign Out"
                  onSubmit={async () => {
                    setShowSignOutConfirm(false);
                    logout();
                  }}
                />
              </Suspense>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full"
                onClick={() => setShowSignOutConfirm(false)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <div className="flex justify-end gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => setShowSignOutConfirm(false)}
              >
                Cancel
              </Button>
              <Button variant="destructive" onClick={() => logout()}>
                Sign Out
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {/* PIN gate for Home Lab Observatory */}
      <Dialog open={showObservatoryPin} onOpenChange={setShowObservatoryPin}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Home Lab Observatory</DialogTitle>
            <DialogDescription>
              Enter a parent PIN to open the homelab dashboard.
            </DialogDescription>
          </DialogHeader>
          <Suspense fallback={null}>
            <ParentPinPad
              prompt="Who is opening Observatory?"
              submitLabel="Open"
              opensOnly
              onSubmit={async () => {
                setShowObservatoryPin(false);
                setShowObservatory(true);
              }}
            />
          </Suspense>
        </DialogContent>
      </Dialog>

      {/* Fullscreen framed Home Lab Observatory overlay */}
      {showObservatory && observatory?.webUrl && (
        <Suspense fallback={null}>
          <ObservatoryOverlay
            webUrl={observatory.webUrl}
            onClose={() => setShowObservatory(false)}
          />
        </Suspense>
      )}

      {showGuestWifi && (
        <Suspense fallback={null}>
          <GuestWifiSheet
            isOpen={showGuestWifi}
            onClose={() => setShowGuestWifi(false)}
          />
        </Suspense>
      )}

      {showPowerOff && (
        <Suspense fallback={null}>
          <PowerOffDialog onClose={() => setShowPowerOff(false)} />
        </Suspense>
      )}

      {showCreatePoll && (
        <Suspense fallback={null}>
          <CreatePollSheet
            isOpen={showCreatePoll}
            onClose={() => setShowCreatePoll(false)}
          />
        </Suspense>
      )}
    </>
  );
}
