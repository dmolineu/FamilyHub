import { create } from "zustand";

interface PinPromptState {
  /** True while the prompt is mounted and can ask (PinPromptHost). */
  hosted: boolean;
  asking: boolean;
  /** Opens the prompt; resolves true once a parent typed their PIN, false if they cancel. */
  ask: () => Promise<boolean>;
  answer: (typed: boolean) => void;
}

/** Everyone waiting on the one prompt that is open. */
let waiting: Array<(typed: boolean) => void> = [];

/**
 * The one PIN prompt for steps a trusted phone may not do by itself. The HTTP client opens
 * it when the server answers PIN_REQUIRED, then does the step again, so no screen needs a
 * PIN step of its own.
 */
export const usePinPromptStore = create<PinPromptState>()((set, get) => ({
  hosted: false,
  asking: false,
  ask: () => {
    if (!get().hosted) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      waiting.push(resolve);
      set({ asking: true });
    });
  },
  answer: (typed) => {
    const answered = waiting;
    waiting = [];
    set({ asking: false });
    for (const resolve of answered) resolve(typed);
  },
}));
