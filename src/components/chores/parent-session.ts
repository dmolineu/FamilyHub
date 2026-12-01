import { createContext, useContext } from "react";
import { useParentGraceStore } from "@/stores";

/** A parent who has unlocked with their face and PIN (or app code). */
export interface ParentSession {
  approverMemberId: string;
  approverName: string;
  /**
   * What stands in for their PIN: the server's 5-minute pass (or the PIN from
   * an older server). Held in memory only, never stored.
   */
  pin: string;
}

/**
 * Lets a screen name the parent itself. Normally unused: the parent who
 * unlocked on this device in the last 5 minutes (the grace store) is the session.
 */
export const ParentSessionContext = createContext<ParentSession | null>(null);

/**
 * The parent who unlocked on this device in the last 5 minutes, or null when
 * nobody has (user, 2026-12-01: no PIN asked again within 5 minutes).
 */
export function useParentSession(): ParentSession | null {
  const provided = useContext(ParentSessionContext);
  const grace = useParentGraceStore((state) => state.grace);
  return provided ?? grace;
}
