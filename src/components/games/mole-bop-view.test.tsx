import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { newMoleState } from "./logic/mole-bop";
import { MoleArtForTest, moleViewKey } from "./mole-bop-game";

/*
 * The wall's Pi stuttered when every animation frame re-rendered a game (2026-12-09).
 * Mole Bop's moles now rise and duck by CSS animation, so the page re-renders only
 * when what it shows changes.
 */
const mole = { id: 7, hole: 2, golden: false, upMs: 0, stayMs: 1000 };

describe("moleViewKey", () => {
  it("a mole getting older does not change the key", () => {
    const s = { ...newMoleState(), moles: [mole] };
    const older = { ...s, moles: [{ ...mole, upMs: 300 }], elapsedMs: 16 };
    expect(moleViewKey(older)).toBe(moleViewKey(s));
  });
  it("a mole appearing or going, a hit, the score, a second and the end do", () => {
    const s = { ...newMoleState(), moles: [mole] };
    const key = moleViewKey(s);
    expect(moleViewKey({ ...s, moles: [] })).not.toBe(key);
    expect(
      moleViewKey({ ...s, moles: [mole, { ...mole, id: 8, hole: 3 }] }),
    ).not.toBe(key);
    expect(
      moleViewKey({ ...s, hits: [{ id: 7, hole: 2, points: 1, atMs: 0 }] }),
    ).not.toBe(key);
    expect(moleViewKey({ ...s, score: 1 })).not.toBe(key);
    expect(moleViewKey({ ...s, elapsedMs: 1000 })).not.toBe(key);
    expect(moleViewKey({ ...s, elapsedMs: 30_000 })).not.toBe(key);
    expect(moleViewKey(null)).not.toBe(key);
  });
});

describe("mole art", () => {
  it("rises and ducks by CSS animation timed to the mole, not by re-rendering", () => {
    const { container } = render(
      <svg role="img" aria-label="hole">
        <MoleArtForTest mole={{ ...mole, upMs: 50 }} reduceMotion={false} />
      </svg>,
    );
    const rise = container.querySelector("[data-mole-rise]") as SVGGElement;
    const duck = container.querySelector("[data-mole-duck]") as SVGGElement;
    expect(rise.style.animationName).toBe("mole-rise");
    expect(rise.style.animationDelay).toBe("-50ms");
    expect(duck.style.animationName).toBe("mole-duck");
    // Ducks for its last 120 ms: starts 1000 - 120 - 50 ms from now.
    expect(duck.style.animationDelay).toBe("830ms");
  });
  it("stays still for reduced motion", () => {
    const { container } = render(
      <svg role="img" aria-label="hole">
        <MoleArtForTest mole={mole} reduceMotion />
      </svg>,
    );
    const rise = container.querySelector("[data-mole-rise]") as SVGGElement;
    expect(rise.style.animationName).toBe("");
  });
});
