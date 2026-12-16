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
  | "weather";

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
  isSettingsOpen: boolean;
  settingsInitialTab: string | null;
  mealPlacementDraft: MealPlacementDraft | null;
  recipeCreationDraft: RecipeCreationDraft | null;
  listDetailIntent: string | null;
  calendarFocusDate: string | null;
  calendarEventIntent: CalendarEventIntent | null;
  mealSlotIntent: MealSlotIntent | null;
  idleReturnBlockers: Record<string, true>;

  // Actions
  setActiveModule: (module: ModuleType | null) => void;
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
  isSettingsOpen: false,
  settingsInitialTab: null,
  mealPlacementDraft: null,
  recipeCreationDraft: null,
  listDetailIntent: null,
  calendarFocusDate: null,
  calendarEventIntent: null,
  mealSlotIntent: null,
  idleReturnBlockers: {},

  // Actions
  setActiveModule: (module) => set({ activeModule: module }),
  openApprovals: () => set({ isApprovalsOpen: true }),
  closeApprovals: () => set({ isApprovalsOpen: false }),
  openThermostat: () => set({ isThermostatOpen: true }),
  closeThermostat: () => set({ isThermostatOpen: false }),
  openSettings: (tab) =>
    set({ isSettingsOpen: true, settingsInitialTab: tab ?? null }),
  closeSettings: () => set({ isSettingsOpen: false, settingsInitialTab: null }),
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
