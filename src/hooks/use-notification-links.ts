import { useEffect } from "react";
import { useAppStore } from "@/stores";

const PARAM = "alerts";

/** Opens what an alert is about; false for one that names nothing to open. */
function openAlert(name: string | null): boolean {
  const { openApprovals, openThermostat } = useAppStore.getState();
  if (name === "approvals") openApprovals();
  else if (name === "thermostat") openThermostat();
  else return false;
  return true;
}

/**
 * Follows the link of a tapped phone notification. With the app open, the
 * service worker (`public/push-sw.js`) posts the link here; with it closed, the
 * app starts at that address instead, as it also does from an ntfy message.
 */
export function useNotificationLinks() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!openAlert(url.searchParams.get(PARAM))) return;
    // Dropped from the address, so a reload doesn't open the sheet again.
    url.searchParams.delete(PARAM);
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    const worker = navigator.serviceWorker;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "FAMILYHUB_NAVIGATE") return;
      const url = String(event.data.url ?? "");
      const name = new URL(url, window.location.origin).searchParams.get(PARAM);
      if (!openAlert(name) && url.includes("chores")) {
        useAppStore.getState().setActiveModule("chores");
      }
    };
    worker.addEventListener("message", onMessage);
    return () => worker.removeEventListener("message", onMessage);
  }, []);
}
