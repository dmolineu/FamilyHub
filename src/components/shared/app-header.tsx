import { Menu } from "lucide-react";
import { useFamilyName } from "@/api";
import { AlertsBell } from "@/components/alerts/alerts-bell";
import { getContextLabel } from "@/components/calendar/utils/context-label";
import { ThemeHeaderLogo, ThemeMascots } from "@/components/theme/theme-decor";
import { HeaderTimerPill } from "@/components/timers/header-timer-pill";
import { Button } from "@/components/ui/button";
import { useHeaderHasWeather, useIsMobile, useNow } from "@/hooks";
import { cn } from "@/lib/utils";
import {
  type ModuleType,
  useAppStore,
  useCalendarStore,
  useIsViewingToday,
} from "@/stores";
import { HeaderWeather } from "./header-weather";
import { MemberThemeSwitcher } from "./member-theme-switcher";

const MODULE_TITLES: Record<Exclude<ModuleType, "calendar">, string> = {
  lists: "Lists",
  chores: "Chores",
  rewards: "Rewards",
  meals: "Meals",
  recipes: "Recipes",
  photos: "Photos",
  games: "Games",
  sports: "Sports",
  learn: "Learn",
  weather: "Weather",
  settings: "Settings",
};

export function AppHeader() {
  // From calendar-store
  const currentDate = useCalendarStore((state) => state.currentDate);
  const calendarView = useCalendarStore((state) => state.calendarView);
  const goToToday = useCalendarStore((state) => state.goToToday);
  const isViewingToday = useIsViewingToday();

  // From family-store
  const familyName = useFamilyName();

  // From app-store
  const openSidebar = useAppStore((state) => state.openSidebar);
  const activeModule = useAppStore((state) => state.activeModule);

  // Mobile detection
  const isMobile = useIsMobile();
  const hasWeather = useHeaderHasWeather();
  // Ticks on the minute so a wall nobody touches still shows the right time.
  const now = useNow();

  const formatDate = (date: Date) => {
    return date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  // Mobile: a single module-aware row — title left, contextual actions + Menu
  // right. The title reflects where you are (family name on Home, calendar
  // context label on Calendar, module name elsewhere).
  if (isMobile) {
    const mobileTitle =
      activeModule === null
        ? familyName || "Family Hub"
        : activeModule === "calendar"
          ? getContextLabel(calendarView, currentDate)
          : MODULE_TITLES[activeModule];

    return (
      <header className="shrink-0 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85 flex items-center justify-between gap-3 min-h-16 px-4 py-3">
        <h1
          data-testid="app-header-context"
          data-module={activeModule ?? "home"}
          className="min-w-0 truncate text-[22px] leading-7 font-semibold text-foreground"
        >
          <ThemeHeaderLogo className="mr-2" />
          {mobileTitle}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          <HeaderTimerPill className="-my-1" />
          <AlertsBell className="-my-1" />
          {activeModule === "calendar" && (
            <button
              type="button"
              onClick={goToToday}
              className={cn(
                // -my-1 for the same reason as the Menu button beside it: the
                // header row is min-h-16 with py-3, so a bare 44px control
                // pushes it to 68px and the header would jump 4px whenever the
                // Calendar module (the only one with a Today button) is opened.
                "-my-1 inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm leading-5 font-semibold transition-colors",
                isViewingToday
                  ? "text-primary/50"
                  : "text-primary hover:bg-primary/10",
              )}
            >
              Today
            </button>
          )}
          <button
            type="button"
            onClick={openSidebar}
            aria-label="Menu"
            className="-my-1 flex h-11 w-11 items-center justify-center rounded-lg text-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>
    );
  }

  // Desktop: one compact row — Menu, family name, date/time inline, the
  // weather where it fits, member dots right.
  return (
    <header
      className={cn(
        "shrink-0 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85",
        "flex items-center justify-between gap-4",
        "px-6 py-2",
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label="Menu"
          className="text-muted-foreground hover:text-foreground"
          onClick={openSidebar}
        >
          <Menu className="h-5 w-5" />
        </Button>
        <h1 className="truncate text-lg leading-7 font-semibold text-foreground">
          <ThemeHeaderLogo className="mr-2" />
          {familyName || "Family Hub"}
        </h1>
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-muted-foreground">
          <span>{formatDate(currentDate)}</span>
          <span>•</span>
          <span>{formatTime(now)}</span>
        </div>
      </div>

      {hasWeather && <HeaderWeather />}

      <ThemeMascots className="hidden shrink-0 lg:flex" />

      <div className="flex shrink-0 items-center gap-1">
        <HeaderTimerPill />
        <AlertsBell />
        {/* The family's faces: tapping one shows that person's theme here */}
        <MemberThemeSwitcher />
      </div>
    </header>
  );
}
