import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "@/stores";
import { useNotificationLinks } from "./use-notification-links";

/** What push-sw.js posts when a notification is tapped with the app open. */
function tapNotification(worker: EventTarget, data: unknown) {
  act(() => {
    worker.dispatchEvent(new MessageEvent("message", { data }));
  });
}

describe("useNotificationLinks", () => {
  let worker: EventTarget;

  beforeEach(() => {
    worker = new EventTarget();
    vi.stubGlobal(
      "navigator",
      Object.assign(Object.create(window.navigator), { serviceWorker: worker }),
    );
    useAppStore.setState({
      isApprovalsOpen: false,
      isThermostatOpen: false,
      activeModule: null,
    });
    window.history.replaceState({}, "", "/");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.replaceState({}, "", "/");
  });

  it("opens Approvals when a notification started the app", () => {
    window.history.replaceState({}, "", "/?alerts=approvals&keep=1");

    renderHook(() => useNotificationLinks());

    expect(useAppStore.getState().isApprovalsOpen).toBe(true);
    // Dropped, so a reload doesn't open it again.
    expect(window.location.search).toBe("?keep=1");
  });

  it("leaves a plain start, and other links, alone", () => {
    window.history.replaceState({}, "", "/?alerts=1");

    renderHook(() => useNotificationLinks());

    expect(useAppStore.getState().isApprovalsOpen).toBe(false);
  });

  it("opens Approvals when one is tapped with the app open", () => {
    renderHook(() => useNotificationLinks());

    tapNotification(worker, {
      type: "FAMILYHUB_NAVIGATE",
      url: "/?alerts=approvals",
    });

    expect(useAppStore.getState().isApprovalsOpen).toBe(true);
  });

  it("opens Chores for a chores link and ignores other messages", () => {
    renderHook(() => useNotificationLinks());

    tapNotification(worker, { type: "OTHER", url: "/?alerts=approvals" });
    expect(useAppStore.getState().isApprovalsOpen).toBe(false);
    tapNotification(worker, { type: "FAMILYHUB_NAVIGATE", url: "/chores" });
    expect(useAppStore.getState().activeModule).toBe("chores");
  });

  it("opens the thermostat for its alert, app closed or open", () => {
    window.history.replaceState({}, "", "/?alerts=thermostat");
    renderHook(() => useNotificationLinks());
    expect(useAppStore.getState().isThermostatOpen).toBe(true);
    expect(useAppStore.getState().isApprovalsOpen).toBe(false);
    expect(window.location.search).toBe("");

    act(() => useAppStore.getState().closeThermostat());
    tapNotification(worker, {
      type: "FAMILYHUB_NAVIGATE",
      url: "/?alerts=thermostat",
    });
    expect(useAppStore.getState().isThermostatOpen).toBe(true);
  });

  it("stops listening when it goes away", () => {
    const { unmount } = renderHook(() => useNotificationLinks());
    unmount();

    tapNotification(worker, {
      type: "FAMILYHUB_NAVIGATE",
      url: "/?alerts=approvals",
    });

    expect(useAppStore.getState().isApprovalsOpen).toBe(false);
  });
});
