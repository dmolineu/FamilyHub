import { lazy, Suspense, useState } from "react";
import { BuiltInAvatarArt } from "@/components/shared/built-in-avatar-art";
import { parseAvatar } from "@/lib/avatars";
import { memberColor } from "@/lib/member-color";
import { isKnownHat } from "@/lib/member-hats";
import type { FamilyColor } from "@/lib/types";
import { cn } from "@/lib/utils";

// The drawings load after the first paint: most pictures wear no hat, and the
// entry chunk is on a budget.
const MemberHatArt = lazy(() =>
  import("@/components/shared/member-hat-art").then((m) => ({
    default: m.MemberHatArt,
  })),
);

const sizeClasses = {
  sm: "w-5 h-5 text-[8px]",
  md: "w-6 h-6 text-[9px]",
  lg: "w-8 h-8 text-xs",
} as const;

interface MemberAvatarProps {
  name: string;
  color: FamilyColor;
  /** The member's stored avatar; without one (or if it fails to load) the initial shows. */
  avatarUrl?: string | null;
  size?: keyof typeof sizeClasses;
  variant?: "filled" | "ring";
  /** Extra classes; sizing classes here win over `size`. */
  className?: string;
  /** A hat drawn above the circle (party, crown...); none when null or unknown. */
  hat?: string | null;
}

/**
 * A member's circle: their photo or character, a built-in picture on their colour, or
 * their initial on their colour. Decorative wherever the name is shown beside it.
 */
export function MemberAvatar({
  name,
  color,
  avatarUrl,
  size = "md",
  variant = "filled",
  className,
  hat,
}: MemberAvatarProps) {
  const colors = memberColor(color);
  const initial = name.charAt(0).toUpperCase();
  const avatar = parseAvatar(avatarUrl);
  // Remembers which picture failed, so a different one gets its own chance to load.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imageSrc = avatar.kind === "image" ? avatar.src : null;
  const showImage = imageSrc !== null && failedSrc !== imageSrc;

  const circle = (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex items-center justify-center rounded-full font-bold shrink-0 overflow-hidden",
        sizeClasses[size],
        variant === "filled"
          ? `${colors.bg} text-white`
          : `border-2 bg-transparent ${colors.text}`,
        className,
      )}
      style={
        variant === "ring"
          ? {
              borderColor: colors.hex,
            }
          : undefined
      }
    >
      {showImage ? (
        <img
          src={imageSrc}
          alt=""
          draggable={false}
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(imageSrc)}
        />
      ) : avatar.kind === "builtin" ? (
        <BuiltInAvatarArt avatarKey={avatar.key} />
      ) : (
        initial
      )}
    </span>
  );

  if (!isKnownHat(hat)) return circle;
  // The circle clips its picture, so the hat sits beside it in a wrapper that
  // takes the circle's size, perched over its top edge.
  return (
    <span aria-hidden="true" className="relative inline-flex shrink-0">
      {circle}
      <Suspense fallback={null}>
        <MemberHatArt
          hatId={hat}
          className="pointer-events-none absolute bottom-[62%] left-1/2 w-[115%] -translate-x-1/2 overflow-visible drop-shadow-sm"
        />
      </Suspense>
    </span>
  );
}
