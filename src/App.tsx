import { lazy, Suspense, useEffect, useState } from "react";
import { useSetupComplete } from "@/api";
import { HomeDashboard } from "@/components/home";
import { MealieOverlayHost } from "@/components/mealie/mealie-overlay-host";
import { ScreensaverHost } from "@/components/screensaver/screensaver-host";
import {
  AppHeader,
  LazyModule,
  MobileBottomNav,
  NavigationTabs,
  OfflineBanner,
  ScreenTransition,
  SidebarMenu,
} from "@/components/shared";
import { LiveGameOverlaySlot } from "@/components/shared/live-game-overlay-slot";
import { Toaster } from "@/components/ui/toaster";
import {
  useAndroidBackButton,
  useApplyDisplay,
  useApplyTheme,
  useGoogleAuthReturn,
  useIsMobile,
  useLargeScreenHomeIdleReturn,
} from "@/hooks";
import { useFamilyStream } from "@/hooks/use-family-stream";
import { usePersonTheme } from "@/hooks/use-member-theme";
import {
  type ModuleType,
  useAppStore,
  useAuthHasHydrated,
  useHasHydrated,
  useIsAuthenticated,
} from "@/stores";
import { useDisplayStore } from "@/stores/display-store";

// Lazy load non-primary modules for code splitting
// Only a wall-mode screen shows messages, so phones never load this chunk.
const CalendarModule = lazy(() =>
  import("@/components/calendar").then((m) => ({
    default: m.CalendarModule,
  })),
);
const WallMessageBanner = lazy(() =>
  import("@/components/messages/wall-message-banner").then((m) => ({
    default: m.WallMessageBanner,
  })),
);
const ChoresView = lazy(() =>
  import("@/components/chores-view").then((m) => ({ default: m.ChoresView })),
);
const RewardsView = lazy(() =>
  import("@/components/rewards-view").then((m) => ({ default: m.RewardsView })),
);
const MealsView = lazy(() =>
  import("@/components/meals-view").then((m) => ({ default: m.MealsView })),
);
const RecipesView = lazy(() =>
  import("@/components/recipes-view").then((m) => ({
    default: m.RecipesView,
  })),
);
const ListsView = lazy(() =>
  import("@/components/lists-view").then((m) => ({ default: m.ListsView })),
);
const PhotosView = lazy(() =>
  import("@/components/photos-view").then((m) => ({ default: m.PhotosView })),
);
const GamesView = lazy(() =>
  import("@/components/games-view").then((m) => ({ default: m.GamesView })),
);
const SportsView = lazy(() =>
  import("@/components/sports-view").then((m) => ({ default: m.SportsView })),
);
const LearnView = lazy(() =>
  import("@/components/learn-view").then((m) => ({ default: m.LearnView })),
);
const WeatherView = lazy(() =>
  import("@/components/weather-view").then((m) => ({
    default: m.WeatherView,
  })),
);
const OnboardingFlow = lazy(() =>
  import("@/components/onboarding").then((m) => ({
    default: m.OnboardingFlow,
  })),
);
const LoginFlow = lazy(() =>
  import("@/components/auth").then((m) => ({ default: m.LoginFlow })),
);
const ChoreApprovalsSheet = lazy(() =>
  import("@/components/chores/chore-approvals-sheet").then((m) => ({
    default: m.ChoreApprovalsSheet,
  })),
);
const SettingsSheet = lazy(() =>
  import("@/components/settings").then((m) => ({ default: m.SettingsSheet })),
);

function renderModule(activeModule: ModuleType | null) {
  if (activeModule === null) {
    return <HomeDashboard />;
  }

  switch (activeModule) {
    case "calendar":
      return (
        <LazyModule label="calendar">
          <CalendarModule />
        </LazyModule>
      );
    case "chores":
      return (
        <LazyModule label="chores">
          <ChoresView />
        </LazyModule>
      );
    case "rewards":
      return (
        <LazyModule label="rewards">
          <RewardsView />
        </LazyModule>
      );
    case "meals":
      return (
        <LazyModule label="meals">
          <MealsView />
        </LazyModule>
      );
    case "recipes":
      return (
        <LazyModule label="recipes">
          <RecipesView />
        </LazyModule>
      );
    case "lists":
      return (
        <LazyModule label="lists">
          <ListsView />
        </LazyModule>
      );
    case "photos":
      return (
        <LazyModule label="photos">
          <PhotosView />
        </LazyModule>
      );
    case "games":
      return (
        <LazyModule label="games">
          <GamesView />
        </LazyModule>
      );
    case "sports":
      return (
        <LazyModule label="sports">
          <SportsView />
        </LazyModule>
      );
    case "learn":
      return (
        <LazyModule label="learn">
          <LearnView />
        </LazyModule>
      );
    case "weather":
      return (
        <LazyModule label="weather">
          <WeatherView />
        </LazyModule>
      );
    default:
      return null;
  }
}

function LoadingScreen() {
  return (
    <div className="h-dvh flex items-center justify-center bg-background">
      <div className="animate-pulse text-muted-foreground">Loading...</div>
    </div>
  );
}

export default function FamilyHub() {
  const activeModule = useAppStore((state) => state.activeModule);
  const hasHydrated = useHasHydrated();
  const authHasHydrated = useAuthHasHydrated();
  const isAuthenticated = useIsAuthenticated();
  const setupComplete = useSetupComplete();
  const isMobile = useIsMobile();
  const isWallDisplay = useDisplayStore((s) => s.mode === "wall");
  const setActiveModule = useAppStore((state) => state.setActiveModule);
  const isApprovalsOpen = useAppStore((state) => state.isApprovalsOpen);
  const closeApprovals = useAppStore((state) => state.closeApprovals);
  const isSettingsOpen = useAppStore((state) => state.isSettingsOpen);
  const settingsInitialTab = useAppStore((state) => state.settingsInitialTab);
  const closeSettings = useAppStore((state) => state.closeSettings);

  useFamilyStream(isAuthenticated && setupComplete);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "FAMILYHUB_NAVIGATE") return;
      const url = String(event.data.url ?? "");
      if (url.includes("alerts=approvals")) {
        useAppStore.getState().openApprovals();
      } else if (url.includes("chores")) {
        useAppStore.getState().setActiveModule("chores");
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, []);

  useApplyTheme();
  usePersonTheme();
  useApplyDisplay();
  useGoogleAuthReturn();
  useAndroidBackButton(isAuthenticated && setupComplete);
  useLargeScreenHomeIdleReturn({
    enabled: isAuthenticated && setupComplete && !isMobile,
    activeModule,
    setActiveModule,
    // Fire-time read on purpose: no shell re-render when blockers flip.
    isBlocked: () =>
      Object.keys(useAppStore.getState().idleReturnBlockers).length > 0,
  });

  // State to toggle between login and onboarding for new users
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Wait for both stores to hydrate from localStorage
  if (!hasHydrated || !authHasHydrated) {
    return <LoadingScreen />;
  }

  // Not authenticated: show login or onboarding
  if (!isAuthenticated) {
    if (showOnboarding) {
      return (
        <>
          <Suspense fallback={<LoadingScreen />}>
            <OnboardingFlow />
          </Suspense>
          <Toaster />
        </>
      );
    }
    return (
      <>
        <Suspense fallback={<LoadingScreen />}>
          <LoginFlow onStartOnboarding={() => setShowOnboarding(true)} />
        </Suspense>
        <Toaster />
      </>
    );
  }

  // Authenticated but setup not complete (edge case)
  if (!setupComplete) {
    return (
      <>
        <Suspense fallback={<LoadingScreen />}>
          <OnboardingFlow />
        </Suspense>
        <Toaster />
      </>
    );
  }

  return (
    <>
      <div className="h-dvh flex flex-col bg-background">
        <AppHeader />

        <div className="flex-1 flex min-h-0 overflow-hidden">
          {!isMobile && <NavigationTabs />}
          <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <ScreenTransition token={activeModule} mode="fade">
              {renderModule(activeModule)}
            </ScreenTransition>
          </main>
        </div>

        <OfflineBanner />
        {isAuthenticated && setupComplete && <MealieOverlayHost />}
        {isAuthenticated && setupComplete && <LiveGameOverlaySlot />}
        <ScreensaverHost enabled={isAuthenticated && setupComplete} />
        {isWallDisplay && isAuthenticated && setupComplete && (
          <Suspense fallback={null}>
            <WallMessageBanner enabled />
          </Suspense>
        )}
        {isMobile && isAuthenticated && setupComplete && <MobileBottomNav />}
        <SidebarMenu />
        {isApprovalsOpen && (
          <Suspense fallback={null}>
            <ChoreApprovalsSheet
              isOpen={isApprovalsOpen}
              onClose={closeApprovals}
            />
          </Suspense>
        )}
        {isSettingsOpen && (
          <Suspense fallback={null}>
            <SettingsSheet
              open={isSettingsOpen}
              onOpenChange={(next) => {
                if (!next) closeSettings();
              }}
              initialTab={settingsInitialTab ?? undefined}
            />
          </Suspense>
        )}
      </div>
      <Toaster />
    </>
  );
}
