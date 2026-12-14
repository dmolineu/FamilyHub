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
