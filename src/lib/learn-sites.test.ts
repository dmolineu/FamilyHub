import { describe, expect, it } from "vitest";
import type { LearnSite } from "@/lib/types";
import {
  groupByCategory,
  LEARN_STARTER_SITES,
  missingStarterSites,
  sitesForMember,
} from "./learn-sites";

function site(id: string, extra: Partial<LearnSite> = {}): LearnSite {
  return {
    id,
    title: id,
    url: `https://${id}.example/`,
    category: "Coding",
    icon: null,
    kind: "LINK",
    sortOrder: 0,
    enabled: true,
    memberIds: [],
    ...extra,
  };
}

describe("LEARN_STARTER_SITES", () => {
  it("has Scratch first, then the rest of the parents' starter list", () => {
    expect(LEARN_STARTER_SITES[0].title).toBe("Scratch");
    expect(LEARN_STARTER_SITES.length).toBeGreaterThanOrEqual(10);
  });

  it("only uses https addresses (the API refuses anything else)", () => {
    for (const starter of LEARN_STARTER_SITES) {
      expect(new URL(starter.url).protocol).toBe("https:");
    }
  });

  it("gives every site a title, category and icon", () => {
    for (const starter of LEARN_STARTER_SITES) {
      expect(starter.title.trim()).not.toBe("");
      expect(starter.category.trim()).not.toBe("");
      expect(starter.icon.trim()).not.toBe("");
    }
  });
});

describe("sitesForMember", () => {
  const forMaya = site("maya-only", { memberIds: ["maya"] });
  const forAll = site("everyone");
  const off = site("off", { enabled: false });

  it("shows a kid the sites for everyone and the ones turned on for them", () => {
    expect(sitesForMember([forMaya, forAll, off], "maya")).toEqual([
      forMaya,
      forAll,
    ]);
    expect(sitesForMember([forMaya, forAll, off], "leo")).toEqual([forAll]);
  });

  it("shows everything switched on when nobody is chosen", () => {
    expect(sitesForMember([forMaya, forAll, off], null)).toEqual([
      forMaya,
      forAll,
    ]);
  });
});

describe("groupByCategory", () => {
  it("keeps the parents' order and puts sites with no category under More", () => {
    const a = site("a", { category: "Coding" });
    const b = site("b", { category: "Science" });
    const c = site("c", { category: "Coding" });
    const d = site("d", { category: null });
    expect(groupByCategory([a, b, c, d])).toEqual([
      { category: "Coding", sites: [a, c] },
      { category: "Science", sites: [b] },
      { category: "More", sites: [d] },
    ]);
  });
});

describe("missingStarterSites", () => {
  it("leaves out starters already on the list, even with a different ending slash or case", () => {
    const scratch = LEARN_STARTER_SITES[0];
    const existing = [
      site("x", { url: scratch.url.replace(/\/$/, "").toUpperCase() }),
    ];
    const missing = missingStarterSites(existing);
    expect(missing).not.toContainEqual(scratch);
    expect(missing).toHaveLength(LEARN_STARTER_SITES.length - 1);
  });

  it("offers them all on an empty list", () => {
    expect(missingStarterSites([])).toEqual(LEARN_STARTER_SITES);
  });
});
