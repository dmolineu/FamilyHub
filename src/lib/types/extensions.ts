/** Icons a home-lab script may ask for; the API refuses anything else. */
export type ExtensionIcon =
  | "pool"
  | "battery"
  | "plug"
  | "power"
  | "thermometer"
  | "water"
  | "info"
  | "alert";

/** A status tile a home-lab script pushed (pool pump, UPS, ...). */
export interface ExtensionWidget {
  source: string;
  key: string;
  title: string;
  value: string;
  detail: string | null;
  icon: ExtensionIcon;
  tone: "ok" | "warn" | "alert";
  updatedAt: string;
  expiresAt: string;
}

/** A notice a home-lab script raised; "high" ones also pushed to parents. */
export interface ExtensionNotice {
  source: string;
  key: string;
  title: string;
  body: string | null;
  severity: "normal" | "high";
  createdAt: string;
  expiresAt: string;
}

/** What GET /extensions returns: everything not yet expired. */
export interface ExtensionFeed {
  widgets: ExtensionWidget[];
  notices: ExtensionNotice[];
}

/** A tile as the parent's picker in Settings lists it, with whether the wall shows it. */
export interface ExtensionTile {
  source: string;
  key: string;
  title: string;
  value: string;
  icon: ExtensionIcon;
  visible: boolean;
}
