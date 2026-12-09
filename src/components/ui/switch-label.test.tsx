import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Label } from "./label";
import { Switch } from "./switch";

/*
 * The wall grows everything by raising the root font size (index.css,
 * :root[data-display="wall"]), so text sized in px stays phone-sized on the 27"
 * panel. And an "off" switch must stand out from the cream cards it sits on.
 */
describe("Label", () => {
  it("is sized in rem so the wall's larger root size grows it", () => {
    render(<Label htmlFor="x">Points</Label>);
    const cls = screen.getByText("Points").className;
    expect(cls).toContain("text-[0.8125rem]");
    expect(cls).not.toMatch(/text-\[\d+px\]/);
  });
});

describe("Switch", () => {
  it("has a visible track and edge when off, not the near-background input colour", () => {
    render(<Switch aria-label="Change with the sun" checked={false} />);
    const cls = screen.getByRole("switch", {
      name: "Change with the sun",
    }).className;
    expect(cls).not.toContain("data-[state=unchecked]:bg-input");
    expect(cls).toContain("data-[state=unchecked]:bg-muted-foreground/40");
    expect(cls).toContain("border-muted-foreground/30");
  });

  it("keeps the primary colour when on", () => {
    render(<Switch aria-label="Games" checked />);
    expect(screen.getByRole("switch", { name: "Games" }).className).toContain(
      "data-[state=checked]:bg-primary",
    );
  });
});
