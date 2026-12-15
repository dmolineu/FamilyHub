import { useRegisterSW } from "virtual:pwa-register/react";
import { useEffect, useRef, useState } from "react";
import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/components/ui/toaster";
import { useDisplayStore } from "@/stores/display-store";

/** How often a page left open asks the server whether a new version exists. */
export const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;

/** How long a wall must go untouched before it installs a waiting update itself. */
export const WALL_UPDATE_IDLE_MS = 5 * 60 * 1000;

/**
 * How long after Reload to reload the page anyway if the new version never takes
 * over (it was already applied in another tab, or the browser is slow to switch).
 */
export const RELOAD_FALLBACK_MS = 4000;

/** The page reload, behind an object so tests can stand in for it. */
export const page = {
  reload: () => window.location.reload(),
};

/**
 * Installs the waiting version and reloads onto it. The plugin's own reload only
 * fires when this page was controlled by a service worker when it loaded; a page
 * opened on a first visit or by a hard refresh (Shift-Cmd-R) never was, so Reload
 * installed the update and then left the old page showing. So reload here when the
 * new version takes over, and after a short wait unless that same version is still
 * waiting: then the browser refused to switch (seen in Firefox 12-14), a reload
 * would only show the same prompt again, and `onStuck` explains instead.
 */
function applyUpdate(
  updateServiceWorker: (reloadPage?: boolean) => unknown,
  registration: ServiceWorkerRegistration | undefined,
  onStuck: () => void,
) {
  const waitingBefore = registration?.waiting ?? null;
  let reloaded = false;
  const reloadOnce = () => {
    if (reloaded) return;
    reloaded = true;
    page.reload();
  };
  navigator.serviceWorker?.addEventListener("controllerchange", reloadOnce, {
    once: true,
  });
  setTimeout(() => {
    if (reloaded) return;
    if (waitingBefore && registration?.waiting === waitingBefore) {
      onStuck();
      return;
    }
    reloadOnce();
  }, RELOAD_FALLBACK_MS);
  void updateServiceWorker(true);
}

/**
 * Tells the user, once per page, that the browser would not switch to the new
 * version. A wall retries after every idle spell, so without the flag its
 * screen would fill with the same message.
 */
function showStuckOnce(shown: { current: boolean }) {
  if (shown.current) return;
  shown.current = true;
  toast({
    title: "Update didn't install",
    description:
      "Your browser kept the old version. Quit and reopen the browser to finish the update.",
    duration: Number.POSITIVE_INFINITY,
  });
}

const ACTIVITY_EVENTS = [
  "pointerdown",
  "keydown",
  "touchstart",
  "wheel",
] as const;

/**
 * Someone may be part-way through a form. The screensaver is a dialog too, but
 * nobody is typing into it, so it never holds an update back.
 */
function hasOpenDialog(): boolean {
  return Array.from(
    document.querySelectorAll(
      '[role="dialog"], [data-vaul-drawer][data-state="open"]',
    ),
  ).some((element) => !element.hasAttribute("data-screensaver"));
}

/**
 * Surfaces a user-controlled "update available" prompt instead of the old
 * `autoUpdate` silent reload. Renders nothing; mount once near the root.
 *
 * On a new service worker, shows a sticky toast with a Reload action that
 * applies the update and reloads onto it (`applyUpdate`); if the browser will not
 * switch to the new version, it says so once instead of reloading in a loop.
 * Phones and laptops are
 * never force-reloaded mid-use. A wall has nobody to tap Reload, so there a
 * waiting update installs itself after five minutes untouched with no dialog
 * open, and every page checks for a new version hourly rather than only when
 * it is reloaded.
 */
export function PWAUpdater() {
  // The Reload action's closure can't reference the same useRegisterSW call's
  // return value directly, so stash it in a ref updated after each render.
  const updateRef = useRef<(reloadPage?: boolean) => void>(() => {});
  const registrationRef = useRef<ServiceWorkerRegistration | undefined>(
    undefined,
  );
  const stuckShownRef = useRef(false);
  const checkTimerRef = useRef<ReturnType<typeof setInterval> | undefined>(
    undefined,
  );
  const [updateWaiting, setUpdateWaiting] = useState(false);
  const wall = useDisplayStore((s) => s.mode === "wall");

  const install = () =>
    applyUpdate(updateRef.current, registrationRef.current, () =>
      showStuckOnce(stuckShownRef),
    );

  const { updateServiceWorker } = useRegisterSW({
    onNeedRefresh() {
      setUpdateWaiting(true);
      toast({
        title: "Update available",
        description: "A new version of Family Hub is ready.",
        duration: Number.POSITIVE_INFINITY,
        action: (
          <ToastAction altText="Reload to update" onClick={() => install()}>
            Reload
          </ToastAction>
        ),
      });
    },
    onOfflineReady() {
      // Honest copy: only the app shell is cached, NOT your data (Option C).
      toast({
        title: "Ready to use",
        description: "Family Hub is installed and the app shell is cached.",
      });
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      registrationRef.current = registration;
      clearInterval(checkTimerRef.current);
      checkTimerRef.current = setInterval(() => {
        // Offline or the server restarting: the next hour tries again.
        registration.update().catch(() => {});
      }, UPDATE_CHECK_INTERVAL_MS);
    },
  });

  useEffect(() => {
    updateRef.current = updateServiceWorker;
  }, [updateServiceWorker]);

  useEffect(() => () => clearInterval(checkTimerRef.current), []);

  useEffect(() => {
    if (!wall || !updateWaiting) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (hasOpenDialog()) {
          arm();
          return;
        }
        applyUpdate(updateRef.current, registrationRef.current, () =>
          showStuckOnce(stuckShownRef),
        );
      }, WALL_UPDATE_IDLE_MS);
    };

    arm();
    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, arm, { passive: true });
    }
    return () => {
      clearTimeout(timer);
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, arm);
      }
    };
  }, [wall, updateWaiting]);

  return null;
}
