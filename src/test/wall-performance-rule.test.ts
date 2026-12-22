import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type Rule } from "postcss";

/** The wall's Pi 5 draws 2560x1440 with a small graphics chip. When a frame's
 * drawing runs even a little past one 60 Hz refresh, Chromium skips every other
 * refresh, and scrolling drops from 60 to 30 fps (measured on the games,
 * 2026-12-11). These rules keep two costs off the wall. jsdom draws nothing, so
 * they read the source the way touch-target-rule.test.ts does. */

const css = postcss.parse(
  readFileSync(join(process.cwd(), "src/index.css"), "utf8"),
);

function declarations(selector: string): Record<string, string> {
  const found: Record<string, string> = {};
  css.walkRules((rule: Rule) => {
    if (rule.selectors.includes(selector)) {
      rule.walkDecls((decl) => {
        found[decl.prop] = decl.value;
      });
    }
  });
  return found;
}

function sourceFiles(): string[] {
  return readdirSync(join(process.cwd(), "src"), {
    encoding: "utf8",
    recursive: true,
  })
    .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
    .map((file) => join("src", file));
}

function read(file: string): string {
  return readFileSync(join(process.cwd(), file), "utf8");
}

describe("wall display: no backdrop blur", () => {
  /** A backdrop blur re-blurs everything under it on every frame. The top and
   * bottom bars are 85-95% solid, so on the wall the blur is barely visible but
   * is paid on every page; dialogs blur the whole 2560x1440 screen. Phones and
   * tablets keep it. */
  it("turns backdrop-filter off for every backdrop-blur class", () => {
    expect(
      declarations(':root[data-display="wall"] [class*="backdrop-blur"]'),
    ).toMatchObject({
      "backdrop-filter": "none",
      "-webkit-backdrop-filter": "none",
    });
  });

  /** The production minifier keeps only the LAST of the prefixed/unprefixed
   * pair; with -webkit- last, the build shipped no unprefixed rule (2026-12-22). */
  it("puts the unprefixed backdrop-filter last, so the build keeps it", () => {
    const props = Object.keys(
      declarations(':root[data-display="wall"] [class*="backdrop-blur"]'),
    );
    expect(props.at(-1)).toBe("backdrop-filter");
  });
});

describe("no transition-all", () => {
  /** transition-all also animates layout properties (width, padding, size), so
   * a class change can set off a layout on every frame of the transition.
   * Name the properties instead: `transition` (colours, opacity, shadow,
   * transform) or `transition-[width]` for a progress bar. */
  it("names the properties it animates", () => {
    const offenders = sourceFiles().filter((f) =>
      /\btransition-all\b/.test(read(f)),
    );
    expect(offenders, "files using transition-all").toEqual([]);
  });

  it("keeps progress bars sliding (they animate width)", () => {
    for (const file of [
      "src/components/chores/chores-people-board.tsx",
      "src/components/chores/chore-assignee-group.tsx",
      "src/components/chores/rewards-sheet.tsx",
    ]) {
      expect(read(file), file).toContain("transition-[width]");
    }
  });

  it("keeps the time picker's selected item growing", () => {
    expect(read("src/components/ui/time-picker.tsx")).toContain(
      "transition-[color,font-size]",
    );
  });
});
