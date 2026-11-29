import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type Rule } from "postcss";

/** A wall display is driven by finger, and on a Mac with a USB touchscreen the
 * finger is a mouse pointer: dragging the page selects text instead of scrolling,
 * so the scrollbar is the only way to scroll. At the app's 8px it is too thin to
 * hit, so wall mode makes it 5x thicker. jsdom draws no scrollbars, so this reads
 * the stylesheet the way touch-target-rule.test.ts reads components. */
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

describe("wall display scrollbars", () => {
  it("are 40px thick, 5x the standard 8px", () => {
    expect(declarations("::-webkit-scrollbar")).toMatchObject({
      width: "8px",
      height: "8px",
    });
    expect(
      declarations(':root[data-display="wall"] ::-webkit-scrollbar'),
    ).toMatchObject({ width: "40px", height: "40px" });
  });

  it("round the thumb to the new thickness", () => {
    expect(
      declarations(':root[data-display="wall"] ::-webkit-scrollbar-thumb'),
    ).toMatchObject({ "border-radius": "20px" });
  });
});
