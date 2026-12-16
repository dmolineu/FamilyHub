import {
  Calendar,
  CheckSquare,
  CloudSun,
  Gamepad2,
  GraduationCap,
  Home,
  Image as ImageIcon,
  ListTodo,
  type LucideIcon,
  MoreHorizontal,
  Star,
  Trophy,
  UtensilsCrossed,
} from "lucide-react";
import { useState } from "react";
import { useAlerts } from "@/api/hooks/use-alerts";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { usePressable } from "@/hooks";
import { cn } from "@/lib/utils";
import {
  type ModuleType,
  navModuleOf,
  useAppStore,
  useDeviceOwnerStore,
  useThemeStore,
} from "@/stores";
import { useProfileNavBadges } from "./use-profile-remaining-chores";

type NavModule = { id: ModuleType | null; label: string; icon: LucideIcon };

// Ordered navigable modules. First PRIMARY_COUNT render in the bar; the rest
// overflow into the "More" sheet.
// Appending a future module here makes it overflow automatically.
const MODULES: NavModule[] = [
  { id: null, label: "Home", icon: Home },
  { id: "calendar", label: "Calendar", icon: Calendar },
  { id: "lists", label: "Lists", icon: ListTodo },
  { id: "chores", label: "Chores", icon: CheckSquare },
  { id: "rewards", label: "Rewards", icon: Star },
  { id: "meals", label: "Meals", icon: UtensilsCrossed },
  { id: "learn", label: "Learn", icon: GraduationCap },
  { id: "games", label: "Games", icon: Gamepad2 },
  { id: "sports", label: "Sports", icon: Trophy },
  { id: "photos", label: "Photos", icon: ImageIcon },
  { id: "weather", label: "Weather", icon: CloudSun },
];
const PRIMARY_COUNT = 4;
const primaryModules = MODULES.slice(0, PRIMARY_COUNT);
const overflowModules = MODULES.slice(PRIMARY_COUNT);

const tabBase =
  "flex min-h-14 min-w-16 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-2 text-[11px] leading-none font-semibold transition-colors";
const tabActive =
  "bg-primary text-primary-foreground shadow-sm shadow-primary/20";
const tabIdle = "text-muted-foreground hover:bg-muted hover:text-foreground";

export function MobileBottomNav() {
  const activeModule = useAppStore((state) => state.activeModule);
  const setActiveModule = useAppStore((state) => state.setActiveModule);
  const { choresLeft, stars } = useProfileNavBadges();
  const personId = useThemeStore((s) => s.person?.memberId ?? null);
  const ownerMemberId = useDeviceOwnerStore((s) => s.ownerMemberId);
  const { data: alertsData } = useAlerts(personId ?? ownerMemberId);
  const hasOverflowAttention = (alertsData?.overflowAttentionCount ?? 0) > 0;
  const [moreOpen, setMoreOpen] = useState(false);
  const pressable = usePressable();

  const overflowActive = overflowModules.some(
    (m) => m.id === navModuleOf(activeModule),
  );

  const selectOverflow = (id: ModuleType | null) => {
    setActiveModule(id);
    setMoreOpen(false);
  };

  return (
    <>
      <nav
        aria-label="Primary"
        inert={moreOpen}
        className="z-30 shrink-0 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85"
      >
        <div
          className="flex gap-1 px-2 pt-2"
          style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
        >
          {primaryModules.map((tab) => {
            const Icon = tab.icon;
            const isActive = navModuleOf(activeModule) === tab.id;
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => setActiveModule(tab.id)}
                onPointerDown={pressable.onPointerDown}
                aria-label={tab.label}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  tabBase,
                  pressable.className,
                  isActive ? tabActive : tabIdle,
                )}
              >
                <span className="relative inline-flex">
                  <Icon className="h-4 w-4" />
                  {tab.id === "chores" && choresLeft > 0 && (
                    <span
                      data-testid="chores-remaining-badge"
                      className="absolute -bottom-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white"
                    >
                      {choresLeft}
                    </span>
                  )}
                </span>
                <span className="whitespace-nowrap leading-3">{tab.label}</span>
              </button>
            );
          })}

          {overflowModules.length > 0 && (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              onPointerDown={pressable.onPointerDown}
              aria-label="More"
              aria-current={overflowActive ? "page" : undefined}
              className={cn(
                tabBase,
                pressable.className,
                overflowActive ? tabActive : tabIdle,
              )}
            >
              <span className="relative inline-flex">
                <MoreHorizontal className="h-4 w-4" />
                {hasOverflowAttention && (
                  <span
                    data-testid="more-overflow-attention-dot"
                    className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-600"
                  />
                )}
              </span>
              <span className="whitespace-nowrap leading-3">More</span>
            </button>
          )}
        </div>
      </nav>

      <MobileSheet
        isOpen={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More"
        // Full height: at half, a phone shows only the first four entries, so
        // Weather and Sports were cut off below Games (found by e2e, 2026-12-13).
        initialHeight="full"
      >
        <div className="space-y-1">
          {overflowModules.map((tab) => {
            const Icon = tab.icon;
            const isActive = navModuleOf(activeModule) === tab.id;
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => selectOverflow(tab.id)}
                onPointerDown={pressable.onPointerDown}
                aria-label={tab.label}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex w-full min-h-11 items-center gap-3 rounded-lg px-3 py-3 text-base font-medium transition-colors",
                  pressable.className,
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-foreground hover:bg-muted",
                )}
              >
                <span className="relative inline-flex">
                  <Icon className="h-5 w-5" />
                  {tab.id === "rewards" && stars > 0 && (
                    <span
                      data-testid="rewards-stars-badge"
                      className="absolute -bottom-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold leading-none text-white"
                    >
                      {stars}
                    </span>
                  )}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </MobileSheet>
    </>
  );
}
