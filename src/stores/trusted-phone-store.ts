import { create } from "zustand";
import { persist } from "zustand/middleware";

export const TRUSTED_PHONE_STORAGE_KEY = "family-hub-trusted-phone";

/** What the server gave this phone after its owner typed their PIN on it. */
export interface TrustedPhone {
  id: string;
  /** Swapped for a 5-minute pass, in place of a PIN. The server keeps only its hash. */
  token: string;
  /** The parent whose phone this is. */
  memberId: string;
}

interface TrustedPhoneState {
  phone: TrustedPhone | null;
  /** Lock was tapped: it asks for the PIN again, also after a reload, until one is typed. */
  paused: boolean;
  trust: (phone: TrustedPhone) => void;
  pause: () => void;
  resume: () => void;
  clear: () => void;
}

/**
 * A parent's own phone, which isn't asked for their PIN except for system changes and
 * deleting photos (user, 2026-12-14). "Who uses this device?" alone can't do that: it is
 * only a note in this browser, which the server can't check.
 */
export const useTrustedPhoneStore = create<TrustedPhoneState>()(
  persist(
    (set) => ({
      phone: null,
      paused: false,
      trust: (phone) => set({ phone, paused: false }),
      pause: () =>
        set((state) => (state.phone ? { paused: true } : { paused: false })),
      resume: () => set({ paused: false }),
      clear: () => set({ phone: null, paused: false }),
    }),
    { name: TRUSTED_PHONE_STORAGE_KEY },
  ),
);
