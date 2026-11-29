/**
 * The hats a member can wear over their picture: ids (matching the server's
 * MemberHats list) and the names the picker reads out. Kept apart from the
 * drawings (components/shared/member-hat-art), which load lazily, so every
 * screen that shows a picture doesn't carry the artwork in its first load.
 */
export const MEMBER_HAT_CHOICES = [
  { id: "party", label: "Party hat" },
  { id: "crown", label: "Crown" },
  { id: "santa", label: "Santa hat" },
  { id: "witch", label: "Witch hat" },
  { id: "bunny", label: "Bunny ears" },
  { id: "beanie", label: "Beanie" },
  { id: "cowboy", label: "Cowboy hat" },
  { id: "pirate", label: "Pirate hat" },
] as const;

/** True for a hat this version draws; false for none or an unknown one. */
export function isKnownHat(id: string | null | undefined): id is string {
  return !!id && MEMBER_HAT_CHOICES.some((hat) => hat.id === id);
}
