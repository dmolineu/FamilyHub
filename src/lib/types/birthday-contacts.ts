import type { MemberBirthday } from "./family";

/**
 * A relative or friend with no profile, kept for their birthday (user, 2026-12-10).
 * Shown with the members' birthdays on the screensaver, the home card and the calendar.
 */
export interface BirthdayContact {
  id: string;
  name: string;
  birthday: MemberBirthday;
  /** None, a built-in picture key, an https link or a small uploaded picture. */
  avatarUrl: string | null;
}

/** Adding or changing a birthday contact. */
export interface BirthdayContactRequest {
  name: string;
  birthday: MemberBirthday;
  avatarUrl?: string | null;
}
