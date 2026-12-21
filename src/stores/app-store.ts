import { create } from "zustand";

export type ModuleType =
  | "calendar"
  | "lists"
  | "chores"
  | "rewards"
  | "meals"
  | "recipes"
  | "photos"
  | "games"
  | "sports"
  | "learn"
  | "weather"
  | "settings";

/**
 * The nav entry that stands for a module. Recipes has no entry of its own: it is a view
 * inside Meals, reached from the Meals page toggle (user, 2026-12-13), so Meals stays
 * highlighted while it shows.
 *
 * @param module the active module, or null for Home
 * @returns the module whose nav entry should be marked current
 */
export function navModuleOf(module: ModuleType | null): ModuleType | null {
  return module === "recipes" ? "meals" : module;
}

export type MealType = "breakfast" | "lunch" | "dinner";

export type MealPlacementDraft = {
  recipeId: string;
  requestedAtWeekStartDate: string;
  source:
    | { kind: "recipes-library" }
    | { kind: "meals-slot"; dayIndex: number; mealType: MealType };
};

export type RecipeCreationDraft = {
  requestedAtWeekStartDate: string;
  dayIndex: number;
  mealType: MealType;
  typedTitle: string;
};

export type CalendarEventIntent = {
  date: string;
  eventKey: string;
};

export type MealSlotIntent = {
  weekStartDate: string;
  dayIndex: number;
  mealType: MealType;
};

interface AppState {
  // State
  activeModule: ModuleType | null; // null = home dashboard (first-class surface on all screen sizes)
  isSidebarOpen: boolean;
  isApprovalsOpen: boolean;
  isThermostatOpen: boolean;
  /** The Settings section to show, when Settings was opened at one. */
  settingsInitialTab: string | null;
  /** Where Settings' Back goes: the page it was opened from (null: Home). */
  settingsReturnModule: ModuleType | null;
  /**
   * A page holding unsaved changes (Settings) can stop a move to another page;
   * it gets the page asked for and says whether to go now.
   */
  leaveGuard: ((next: ModuleType | null) => boolean) | null;
  mealPlacementDraft: MealPlacementDraft | null;
  recipeCreationDraft: RecipeCreationDraft | null;
  listDetailIntent: string | null;
  calendarFocusDate: string | null;
  calendarEventIntent: CalendarEventIntent | null;
  mealSlotIntent: MealSlotIntent | null;
  idleReturnBlockers: Record<string, true>;

  // Actions
  /**
   * Shows a page. A leave guard may hold the move; `force` skips it (the wall's
   * idle return to Home, or a move the guard itself has already allowed).
   */
  setActiveModule: (
    module: ModuleType | null,
    options?: { force?: boolean },
  ) => void;
  /** Sets the leave guard; returns a function that removes it. */
  setLeaveGuard: (guard: (next: ModuleType | null) => boolean) => () => void;
  startMealPlacementFromRecipe: (draft: MealPlacementDraft) => void;
  consumeMealPlacementDraft: () => MealPlacementDraft | null;
  startRecipeCreationFromMealSlot: (draft: RecipeCreationDraft) => void;
  consumeRecipeCreationDraft: () => RecipeCreationDraft | null;
  openSidebar: () => void;
  closeSidebar: () => void;
  toggleSidebar: () => void;
  openApprovals: () => void;
  closeApprovals: () => void;
  openThermostat: () => void;
  closeThermostat: () => void;
  openSettings: (tab?: string) => void;
  closeSettings: () => void;
  openListDetail: (listId: string) => void;
  consumeListDetailIntent: () => string | null;
  focusCalendarDate: (date: string) => void;
  consumeCalendarFocusDate: () => string | null;
  openCalendarEvent: (intent: CalendarEventIntent) => void;
  clearCalendarEventIntent: () => void;
  focusMealSlot: (intent: MealSlotIntent) => void;
  consumeMealSlotIntent: () => MealSlotIntent | null;
  setIdleReturnBlocked: (key: string, blocked: boolean) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  // Initial state - null shows the home dashboard on every screen size
  activeModule: null,
  isSidebarOpen: false,
  isApprovalsOpen: false,
  isThermostatOpen: false,
  settingsInitialTab: null,
  settingsReturnModule: null,
  leaveGuard: null,
  mealPlacementDraft: null,
  recipeCreationDraft: null,
  listDetailIntent: null,
  calendarFocusDate: null,
  calendarEventIntent: null,
  mealSlotIntent: null,
  idleReturnBlockers: {},

  // Actions
  setActiveModule: (module, options) => {
    const { activeModule, leaveGuard } = get();
    if (
      !options?.force &&
      leaveGuard &&
      module !== activeModule &&
      !leaveGuard(module)
    ) {
      return;
    }
    set({ activeModule: module });
  },
  setLeaveGuard: (guard) => {
    set({ leaveGuard: guard });
    return () => {
      if (get().leaveGuard === guard) set({ leaveGuard: null });
    };
  },
  openApprovals: () => set({ isApprovalsOpen: true }),
  closeApprovals: () => set({ isApprovalsOpen: false }),
  openThermostat: () => set({ isThermostatOpen: true }),
  closeThermostat: () => set({ isThermostatOpen: false }),
  openSettings: (tab) => {
    const current = get().activeModule;
    set({
      activeModule: "settings",
      settingsInitialTab: tab ?? null,
      // Opening a section while Settings shows keeps the way back.
      settingsReturnModule:
        current === "settings" ? get().settingsReturnModule : current,
    });
  },
  closeSettings: () =>
    set({
      activeModule: get().settingsReturnModule,
      settingsInitialTab: null,
      settingsReturnModule: null,
    }),
  startMealPlacementFromRecipe: (draft) =>
    set({ mealPlacementDraft: draft, activeModule: "meals" }),
  consumeMealPlacementDraft: () => {
    const draft = get().mealPlacementDraft;
    set({ mealPlacementDraft: null });
    return draft;
  },
  startRecipeCreationFromMealSlot: (draft) =>
    set({ recipeCreationDraft: draft, activeModule: "recipes" }),
  consumeRecipeCreationDraft: () => {
    const draft = get().recipeCreationDraft;
    set({ recipeCreationDraft: null });
    return draft;
  },
  openSidebar: () => set({ isSidebarOpen: true }),
  closeSidebar: () => set({ isSidebarOpen: false }),
  toggleSidebar: () =>
    set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
  openListDetail: (listId) =>
    set({ listDetailIntent: listId, activeModule: "lists" }),
  consumeListDetailIntent: () => {
    const v = get().listDetailIntent;
    set({ listDetailIntent: null });
    return v;
  },
  focusCalendarDate: (date) =>
    set({ calendarFocusDate: date, activeModule: "calendar" }),
  consumeCalendarFocusDate: () => {
    const v = get().calendarFocusDate;
    set({ calendarFocusDate: null });
    return v;
  },
  openCalendarEvent: (intent) =>
    set({
      calendarEventIntent: intent,
      calendarFocusDate: null,
      activeModule: "calendar",
    }),
  clearCalendarEventIntent: () => set({ calendarEventIntent: null }),
  focusMealSlot: (intent) =>
    set({
      mealSlotIntent: intent,
      mealPlacementDraft: null,
      activeModule: "meals",
    }),
  // Return value is unused by reactive consumers (they read mealSlotIntent
  // directly); this is a clear disguised as a getter, mirroring the other
  // consume* actions.
  consumeMealSlotIntent: () => {
    const v = get().mealSlotIntent;
    set({ mealSlotIntent: null });
    return v;
  },
  // Registers/clears an explicit idle-return blocker for create/edit surfaces
  // that don't render a Radix dialog or vaul drawer (those block automatically
  // — see hasBlockingSurface in use-large-screen-home-idle-return.ts). See the
  // meals-view active-flow effect for the reference usage.
  setIdleReturnBlocked: (key, blocked) =>
    set((state) => {
      const isBlocked = key in state.idleReturnBlockers;
      // No-op guard: redundant calls must not clone the record or notify.
      if (blocked === isBlocked) return state;
      const next = { ...state.idleReturnBlockers };
      if (blocked) next[key] = true;
      else delete next[key];
      return { idleReturnBlockers: next };
    }),
}));

// Idle-return blocker keys live here so producers and tests can't drift.
export const IDLE_BLOCKER_MEALS_FLOW = "meals-active-flow";
