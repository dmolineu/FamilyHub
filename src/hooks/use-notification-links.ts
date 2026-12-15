import { useEffect } from "react";
import { useAppStore } from "@/stores";

const PARAM = "alerts";
const APPROVALS = "approvals";

/**
 * Follows the link of a tapped phone notification. With the app open, the
 * service worker (`public/push-sw.js`) posts the link here; with it closed, the
 * app starts at that address instead, as it also does from an ntfy message.
 */
export function useNotificationLinks() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get(PARAM) !== APPROVALS) return;
    // Dropped from the address, so a reload doesn't open the sheet again.
    url.searchParams.delete(PARAM);
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    useAppStore.getState().openApprovals();
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    const worker = navigator.serviceWorker;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "FAMILYHUB_NAVIGATE") return;
      const url = String(event.data.url ?? "");
      if (url.includes(`${PARAM}=${APPROVALS}`)) {
        useAppStore.getState().openApprovals();
      } else if (url.includes("chores")) {
        useAppStore.getState().setActiveModule("chores");
      }
    };
    worker.addEventListener("message", onMessage);
    return () => worker.removeEventListener("message", onMessage);
  }, []);
}
