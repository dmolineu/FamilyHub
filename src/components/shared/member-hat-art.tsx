import type { ReactNode } from "react";

/**
 * The hats a member can wear over their picture, drawn here as simple vector
 * shapes (original art, no images to load), so a hat paints offline and at any
 * size. The ids match the server's list (MemberHats in the API); a hat this
 * version does not know is not drawn.
 *
 * Each drawing sits in a 100 x 70 box whose bottom edge rests on the top of the
 * picture's circle.
 */
export interface MemberHat {
  id: string;
  /** The name read out by the picker. */
  label: string;
  art: ReactNode;
}

export const MEMBER_HATS: readonly MemberHat[] = [
  {
    id: "party",
    label: "Party hat",
    art: (
      <>
        <path d="M50 4 L76 66 L24 66 Z" fill="#f472b6" />
        <path
          d="M44 18 L58 22 M38 32 L64 38 M32 46 L70 54"
          stroke="#fde047"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <circle cx="50" cy="6" r="6" fill="#38bdf8" />
        <path
          d="M22 66 Q50 60 78 66"
          stroke="#fde047"
          strokeWidth="4"
          fill="none"
        />
      </>
    ),
  },
  {
    id: "crown",
    label: "Crown",
    art: (
      <>
        <path
          d="M18 66 L22 28 L36 46 L50 20 L64 46 L78 28 L82 66 Z"
          fill="#facc15"
          stroke="#a16207"
          strokeWidth="2"
        />
        <rect x="18" y="56" width="64" height="10" fill="#eab308" />
        <circle cx="50" cy="20" r="4" fill="#ef4444" />
        <circle cx="22" cy="28" r="3.5" fill="#3b82f6" />
        <circle cx="78" cy="28" r="3.5" fill="#3b82f6" />
        <circle cx="50" cy="61" r="3" fill="#ef4444" />
      </>
    ),
  },
  {
    id: "santa",
    label: "Santa hat",
    art: (
      <>
        <path
          d="M22 58 Q30 10 62 12 Q86 16 88 40 L80 42 Q74 26 60 28 Q76 40 76 58 Z"
          fill="#dc2626"
        />
        <rect x="16" y="54" width="68" height="14" rx="7" fill="#f8fafc" />
        <circle cx="86" cy="44" r="8" fill="#f8fafc" />
      </>
    ),
  },
  {
    id: "witch",
    label: "Witch hat",
    art: (
      <>
        <path d="M34 58 L56 2 Q60 0 60 6 L66 58 Z" fill="#1f2937" />
        <ellipse cx="50" cy="62" rx="44" ry="7" fill="#111827" />
        <rect x="34" y="48" width="32" height="8" fill="#7c3aed" />
        <rect
          x="45"
          y="47"
          width="10"
          height="10"
          fill="none"
          stroke="#facc15"
          strokeWidth="2.5"
        />
      </>
    ),
  },
  {
    id: "bunny",
    label: "Bunny ears",
    art: (
      <>
        <ellipse
          cx="34"
          cy="30"
          rx="10"
          ry="28"
          fill="#f8fafc"
          stroke="#e2e8f0"
          strokeWidth="2"
          transform="rotate(-12 34 30)"
        />
        <ellipse
          cx="34"
          cy="32"
          rx="5"
          ry="20"
          fill="#fbcfe8"
          transform="rotate(-12 34 32)"
        />
        <ellipse
          cx="66"
          cy="30"
          rx="10"
          ry="28"
          fill="#f8fafc"
          stroke="#e2e8f0"
          strokeWidth="2"
          transform="rotate(12 66 30)"
        />
        <ellipse
          cx="66"
          cy="32"
          rx="5"
          ry="20"
          fill="#fbcfe8"
          transform="rotate(12 66 32)"
        />
        <path
          d="M22 66 Q50 54 78 66"
          stroke="#f472b6"
          strokeWidth="6"
          fill="none"
          strokeLinecap="round"
        />
      </>
    ),
  },
  {
    id: "beanie",
    label: "Beanie",
    art: (
      <>
        <path d="M18 60 Q18 18 50 18 Q82 18 82 60 Z" fill="#2563eb" />
        <rect x="16" y="54" width="68" height="14" rx="5" fill="#1d4ed8" />
        <path
          d="M24 56 V66 M32 56 V66 M40 56 V66 M48 56 V66 M56 56 V66 M64 56 V66 M72 56 V66"
          stroke="#3b82f6"
          strokeWidth="2.5"
        />
        <circle cx="50" cy="14" r="9" fill="#f8fafc" />
      </>
    ),
  },
  {
    id: "cowboy",
    label: "Cowboy hat",
    art: (
      <>
        <path
          d="M30 58 Q30 18 42 20 Q50 30 58 20 Q70 18 70 58 Z"
          fill="#92400e"
        />
        <path
          d="M4 52 Q10 66 50 66 Q90 66 96 52 Q88 60 50 60 Q12 60 4 52 Z"
          fill="#78350f"
        />
        <rect x="30" y="50" width="40" height="6" fill="#451a03" />
      </>
    ),
  },
  {
    id: "pirate",
    label: "Pirate hat",
    art: (
      <>
        <path
          d="M8 60 Q20 28 50 24 Q80 28 92 60 Q70 50 50 52 Q30 50 8 60 Z"
          fill="#111827"
        />
        <path
          d="M8 60 Q50 70 92 60"
          stroke="#facc15"
          strokeWidth="3"
          fill="none"
        />
        <circle cx="50" cy="38" r="7" fill="#f8fafc" />
        <circle cx="47.5" cy="37" r="1.6" fill="#111827" />
        <circle cx="52.5" cy="37" r="1.6" fill="#111827" />
        <path
          d="M43 48 L57 42 M43 42 L57 48"
          stroke="#f8fafc"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </>
    ),
  },
];

/** A hat by its id, or undefined for none or one this version does not draw. */
export function findMemberHat(
  id: string | null | undefined,
): MemberHat | undefined {
  return id ? MEMBER_HATS.find((hat) => hat.id === id) : undefined;
}

/** The drawing of one hat, filling its box; decorative. */
export function MemberHatArt({
  hat,
  className,
}: {
  hat: MemberHat;
  className?: string;
}) {
  return (
    <svg
      data-testid={`member-hat-${hat.id}`}
      viewBox="0 0 100 70"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {hat.art}
    </svg>
  );
}
