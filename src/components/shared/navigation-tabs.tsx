import {
  BookOpenText,
  Calendar,
  CheckSquare,
  CloudSun,
  Gamepad2,
  GraduationCap,
  Home,
  ImageIcon,
  ListTodo,
  Lock,
  type LucideIcon,
  Power,
  Star,
  Trophy,
  UtensilsCrossed,
} from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { hasScreenHelper } from "@/lib/games-agent";
import { cn } from "@/lib/utils";
import { type ModuleType, useAppStore } from "@/stores";
import { useDisplayStore } from "@/stores/display-store";
import { useProfileNavBadges } from "./use-profile-remaining-chores";

const ScreenLockSheet = lazy(() =>
  import("@/components/screensaver/screen-lock-sheet").then((m) => ({
    default: m.ScreenLockSheet,
  })),
);

const PowerOffDialog = lazy(() =>
  import("@/components/shared/power-off-dialog").then((m) => ({
    default: m.PowerOffDialog,
  })),
);

/**
 * True on the wall screen when its Pi helper answers. Only the wall asks, so
 * phones and laptops never reach for a helper they don't have.
 */
function useScreenHelper(): boolean {
  const isWall = useDisplayStore((state) => state.mode === "wall");
  const [present, setPresent] = useState(false);
  useEffect(() => {
    if (!isWall) {
      setPresent(false);
      return;
    }
    let live = true;
    hasScreenHelper().then((ok) => {
      if (live) setPresent(ok);
    });
    return () => {
      live = false;
    };
  }, [isWall]);
  return present;
}

// Keep TabType export for backward compatibility
export type TabType = ModuleType;

type DesktopNavItem = {
  id: ModuleType | null;
  label: string;
  icon: LucideIcon;
};

const tabs: DesktopNavItem[] = [
  { id: null, label: "Home", icon: Home },
  { id: "calendar", label: "Calendar", icon: Calendar },
  { id: "weather", label: "Weather", icon: CloudSun },
  { id: "chores", label: "Chores", icon: CheckSquare },
  { id: "rewards", label: "Rewards", icon: Star },
  { id: "meals", label: "Meals", icon: UtensilsCrossed },
  { id: "recipes", label: "Recipes", icon: BookOpenText },
  { id: "lists", label: "Lists", icon: ListTodo },
  { id: "photos", label: "Photos", icon: ImageIcon },
  { id: "games", label: "Games", icon: Gamepad2 },
  { id: "sports", label: "Sports", icon: Trophy },
  { id: "learn", label: "Learn", icon: GraduationCap },
];

export function NavigationTabs() {
  const activeModule = useAppStore((state) => state.activeModule);
  const setActiveModule = useAppStore((state) => state.setActiveModule);
  const { choresLeft, stars } = useProfileNavBadges();
  const [isLockOpen, setLockOpen] = useState(false);
  const [isPowerOpen, setPowerOpen] = useState(false);
  const canPowerOff = useScreenHelper();

  return (
    <>
      {/* Tight spacing and no scrollbar: every item fits the wall's 1440 px height, which
          scrolled with the roomier spacing (user, 2026-12-12). Still scrolls on a short
          window, just without a bar. */}
      <nav
        aria-label="Primary"
        className="flex w-20 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none] py-3 bg-card border-r border-border shrink-0"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeModule === tab.id;

          return (
            <button
              key={tab.label}
              type="button"
              onClick={() => setActiveModule(tab.id)}
              aria-label={tab.label}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex flex-col items-center gap-1 px-2 py-2 rounded-xl w-16 transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <span className="relative inline-flex">
                <Icon className="h-5 w-5" />
                {tab.id === "chores" && choresLeft > 0 && (
                  <span
                    data-testid="chores-remaining-badge"
                    className="absolute -bottom-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white"
                  >
                    {choresLeft}
                  </span>
                )}
                {tab.id === "rewards" && stars > 0 && (
                  <span
                    data-testid="rewards-stars-badge"
                    className="absolute -bottom-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold leading-none text-white"
                  >
                    {stars}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-medium">{tab.label}</span>
            </button>
          );
        })}

        {canPowerOff && (
          <button
            type="button"
            onClick={() => setPowerOpen(true)}
            className="mt-auto flex flex-col items-center gap-1 px-2 py-2 rounded-xl w-16 transition-colors text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Power className="h-5 w-5" />
            <span className="text-[10px] font-medium">Power</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setLockOpen(true)}
          className={cn(
            !canPowerOff && "mt-auto",
            "flex flex-col items-center gap-1 px-2 py-2 rounded-xl w-16 transition-colors text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <Lock className="h-5 w-5" />
          <span className="text-[10px] font-medium">Lock</span>
        </button>
      </nav>

      {isLockOpen && (
        <Suspense fallback={null}>
          <ScreenLockSheet isOpen onClose={() => setLockOpen(false)} />
        </Suspense>
      )}

      {isPowerOpen && (
        <Suspense fallback={null}>
          <PowerOffDialog onClose={() => setPowerOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
