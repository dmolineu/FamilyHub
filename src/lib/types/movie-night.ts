/** A movie from the family's Plex libraries, as Movie Night lists it. */
export interface MovieNightMovie {
  ratingKey: string;
  title: string;
  year: number | null;
  minutes: number;
  contentRating: string | null;
  summary: string | null;
  watched: boolean;
  /** A holiday genre, collection or title (Christmas, Halloween, ...). */
  holiday: boolean;
  hasPoster: boolean;
}

/** Tonight's filters. */
export interface MovieNightFilter {
  maxMinutes: number | null;
  unwatched: boolean;
  holiday: boolean;
}

/** A movie found in Seerr's search, for "ask for a new movie". */
export interface SeerrMovie {
  tmdbId: number;
  title: string;
  year: number | null;
  overview: string | null;
  /** On Plex already, asked for already (not here yet), or neither. */
  status: "available" | "requested" | "none";
  /** The poster's name, e.g. "/abc.jpg"; absent from an older API. */
  posterPath?: string | null;
}

/** A movie someone asked for: waiting for a parent, sent to Seerr, or declined. */
export interface MovieAsk {
  id: string;
  tmdbId: number;
  title: string;
  year: number | null;
  askedByMemberId: string | null;
  status: "WAITING" | "SENT" | "DECLINED";
  createdAt: string;
  decidedAt: string | null;
}

/** What asking for a movie sends. */
export interface MovieAskRequest {
  tmdbId: number;
  title: string;
  year: number | null;
  askedByMemberId: string | null;
}
