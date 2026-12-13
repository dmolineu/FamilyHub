import type { LearnSite } from "@/lib/types";

/** A site "Add suggested sites" offers; parents tick who sees it afterwards. */
export interface StarterSite {
  title: string;
  url: string;
  category: string;
  icon: string;
}

/**
 * The plan's starter list for kids aged 6 to 10 (PLAN-2026-12-13-learn-sites.md).
 * Each address answered on 2026-12-13; none was vetted for ads or touch yet, so parents
 * switch off what doesn't suit. Scratch comes first: it is what the family asked for.
 */
export const LEARN_STARTER_SITES: StarterSite[] = [
  {
    title: "Scratch",
    url: "https://scratch.mit.edu/projects/editor/",
    category: "Coding",
    icon: "🐱",
  },
  {
    title: "Scratch tutorials",
    url: "https://scratch.mit.edu/projects/editor/?tutorial=getStarted",
    category: "Coding",
    icon: "🧩",
  },
  {
    title: "Scratch ideas",
    url: "https://scratchfoundation.org/learn",
    category: "Coding",
    icon: "💡",
  },
  {
    title: "Code.org",
    url: "https://code.org/",
    category: "Coding",
    icon: "💻",
  },
  {
    title: "Blockly Games",
    url: "https://blockly.games/",
    category: "Coding",
    icon: "🧱",
  },
  {
    title: "Raspberry Pi projects",
    url: "https://projects.raspberrypi.org/en",
    category: "Coding",
    icon: "🍓",
  },
  {
    title: "PBS Kids games",
    url: "https://pbskids.org/games",
    category: "Play & learn",
    icon: "🎈",
  },
  {
    title: "NASA Kids' Club",
    url: "https://www.nasa.gov/learning-resources/nasa-kids-club/",
    category: "Science",
    icon: "🚀",
  },
  {
    title: "National Geographic Kids",
    url: "https://kids.nationalgeographic.com/",
    category: "Science",
    icon: "🦁",
  },
  {
    title: "Chrome Music Lab",
    url: "https://musiclab.chromeexperiments.com/",
    category: "Music & art",
    icon: "🎵",
  },
  {
    title: "Typing practice",
    url: "https://www.typing.com/",
    category: "Skills",
    icon: "⌨️",
  },
  {
    title: "Duolingo",
    url: "https://www.duolingo.com/",
    category: "Skills",
    icon: "🦉",
  },
];

/** The heading for sites with no category. */
const NO_CATEGORY = "More";

/**
 * The switched-on sites a person may open: those for everyone and those turned on for
 * them. With nobody chosen, every switched-on site.
 */
export function sitesForMember(
  sites: LearnSite[],
  memberId: string | null,
): LearnSite[] {
  return sites.filter(
    (site) =>
      site.enabled &&
      (memberId === null ||
        site.memberIds.length === 0 ||
        site.memberIds.includes(memberId)),
  );
}

/** Sites under their category headings, in the order each category first appears. */
export function groupByCategory(
  sites: LearnSite[],
): { category: string; sites: LearnSite[] }[] {
  const groups = new Map<string, LearnSite[]>();
  for (const site of sites) {
    const category = site.category?.trim() || NO_CATEGORY;
    groups.set(category, [...(groups.get(category) ?? []), site]);
  }
  return [...groups].map(([category, grouped]) => ({
    category,
    sites: grouped,
  }));
}

/** Compares addresses the way a parent would: case and a last slash don't matter. */
function sameAddress(url: string): string {
  return url.trim().toLowerCase().replace(/\/+$/, "");
}

/** The starter sites not on the list yet, so adding them twice adds nothing twice. */
export function missingStarterSites(existing: LearnSite[]): StarterSite[] {
  const have = new Set(existing.map((site) => sameAddress(site.url)));
  return LEARN_STARTER_SITES.filter(
    (starter) => !have.has(sameAddress(starter.url)),
  );
}
