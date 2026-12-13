/** A short typed message the wall shows and reads aloud, until dismissed or a day old. */
export interface WallMessage {
  id: string;
  text: string;
  /** Who sent it, if they said; null when nobody did or they were deleted. */
  fromMemberId: string | null;
  /** The sender's name as it was when sent. */
  fromName: string | null;
  /** An instant (ISO 8601). */
  createdAt: string;
  /** Optional PNG data URL from the finger-drawn note board. */
  drawingDataUrl?: string | null;
}

/** Sending a message to the wall. */
export interface SendWallMessageRequest {
  text: string;
  fromMemberId?: string | null;
  drawingDataUrl?: string | null;
}
