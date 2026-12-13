import { create } from "zustand";
import { persist } from "zustand/middleware";

export const DEVICE_OWNER_STORAGE_KEY = "family-hub-device-owner";

interface DeviceOwnerState {
  /** Family member who owns this phone/device, or null on a shared wall display. */
  ownerMemberId: string | null;
  /** True if the user dismissed the "Who uses this phone?" prompt without picking. */
  dismissedPrompt: boolean;
  setOwnerMemberId: (memberId: string | null) => void;
  dismissPrompt: () => void;
}

export const useDeviceOwnerStore = create<DeviceOwnerState>()(
  persist(
    (set) => ({
      ownerMemberId: null,
      dismissedPrompt: false,
      setOwnerMemberId: (ownerMemberId) =>
        set({ ownerMemberId, dismissedPrompt: true }),
      dismissPrompt: () => set({ dismissedPrompt: true }),
    }),
    {
      name: DEVICE_OWNER_STORAGE_KEY,
    },
  ),
);
