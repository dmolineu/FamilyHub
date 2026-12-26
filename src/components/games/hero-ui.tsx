import type { ReactNode } from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { KidHero } from "./kid-heroes";
import type { HeroSlot } from "./logic/tag-team-dash";

/** A hero's round portrait (pack picture, or their initial on their colour); decorative. */
export function HeroPortrait({
  hero,
  size = "md",
}: {
  hero: KidHero;
  /** `fill`: as big as the box it is put in. */
  size?: "sm" | "md" | "lg" | "fill";
}) {
  const box =
    size === "sm"
      ? "h-7 w-7 lg:h-9 lg:w-9"
      : size === "lg"
        ? "h-24 w-24"
        : size === "fill"
          ? "h-full w-full"
          : "h-12 w-12";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white shadow",
        box,
      )}
      style={{ backgroundColor: hero.colorHex }}
    >
      {hero.portraitSrc ? (
        <img
          src={hero.portraitSrc}
          alt=""
          className="h-full w-full object-cover"
        />
      ) : size === "sm" ? null : (
        <span className="text-xl font-bold text-white">
          {hero.name.charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}

/**
 * Who's playing: the kid whose session it is starts picked; tapping a hero adds or
 * removes them, and the last one can't be removed.
 */
export function usePlayerPick(startSlot: HeroSlot) {
  const [players, setPlayers] = useState<HeroSlot[]>([startSlot]);
  const toggle = (slot: HeroSlot) =>
    setPlayers((prev) => {
      if (prev.includes(slot)) {
        return prev.length > 1 ? prev.filter((p) => p !== slot) : prev;
      }
      return [...prev, slot].sort((a, b) => a - b) as HeroSlot[];
    });
  const pickAll = () => setPlayers([0, 1, 2]);
  return { players, toggle, pickAll };
}

/** The start screen's tap-to-pick row of heroes, with an "All 3 kids" shortcut. */
export function HeroPicker({
  heroes,
  players,
  onToggle,
  onPickAll,
  caption,
}: {
  heroes: readonly KidHero[];
  players: readonly HeroSlot[];
  onToggle: (slot: HeroSlot) => void;
  onPickAll: () => void;
  /** A short line under each hero's name (their station, plant or power). */
  caption?: (hero: KidHero) => string;
}) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-3">
        {heroes.map((h) => {
          const on = players.includes(h.slot);
          return (
            <button
              key={h.slot}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(h.slot)}
              className={cn(
                "flex min-h-24 min-w-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-2 transition",
                on
                  ? "scale-[1.03] border-amber-300 bg-white/20 text-white"
                  : "border-white/25 bg-black/30 text-white/60",
              )}
            >
              <HeroPortrait hero={h} />
              <span className="text-sm font-bold">{h.name}</span>
              {caption && (
                <span className="text-xs text-amber-200">{caption(h)}</span>
              )}
            </button>
          );
        })}
      </div>
      <Button
        type="button"
        variant="secondary"
        className="min-h-11"
        onClick={onPickAll}
      >
        All 3 kids
      </Button>
    </div>
  );
}

/**
 * The top bar's list of everyone in the game, by name, with the one acting now
 * highlighted (if the game has one) and an optional extra per player (their wall).
 */
export function PlayersBar({
  heroes,
  slots,
  activeSlot = null,
  extra,
}: {
  heroes: readonly KidHero[];
  slots: readonly HeroSlot[];
  activeSlot?: HeroSlot | null;
  extra?: (slot: HeroSlot, index: number) => ReactNode;
}) {
  return (
    <ul aria-label="Players" className="flex flex-wrap items-center gap-1.5">
      {slots.map((slot, i) => {
        const h = heroes[slot];
        const on = slot === activeSlot;
        return (
          <li
            key={slot}
            aria-current={on ? "true" : undefined}
            className={cn(
              "flex items-center gap-1.5 rounded-full border-2 py-0.5 pr-3 pl-0.5 text-base lg:text-xl",
              on
                ? "border-amber-400 bg-amber-400/25 text-foreground shadow"
                : "border-transparent text-foreground",
            )}
          >
            <HeroPortrait hero={h} size="sm" />
            {h.name}
            {extra?.(slot, i)}
          </li>
        );
      })}
    </ul>
  );
}
