import { AUTH_TOKEN_STORAGE_KEY } from "@/lib/constants";

/**
 * The wall's games helper (pi5/games-agent in the home-lab repo): a small service on
 * the Pi behind the wall screen, reachable only from that Pi, that starts RetroArch for
 * a paid game session and closes it when the time is up. Phones and laptops have no
 * helper, so they never call it.
 */
export const AGENT_URL = "http://127.0.0.1:8765";

/** How long to wait for the helper before deciding there isn't one. */
const PROBE_MS = 1500;

/**
 * How long to wait for the list of console games. Much longer than the probe: the games
 * folder is on the NAS and lets go when idle, and reconnecting took 5.4 s on 2026-12-16,
 * when a 1.5 s wait made the games vanish from the page.
 */
export const GAMES_LIST_MS = 20_000;

export interface ConsoleSystem {
  id: string;
  name: string;
  games: Array<{ id: string; title: string }>;
}

async function messageOf(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string };
    return body.message ?? `The game didn't start (${response.status}).`;
  } catch {
    return `The game didn't start (${response.status}).`;
  }
}

/**
 * The console games installed on this screen; empty when there is no helper.
 *
 * @throws when the helper is there but is too slow or can't list its games, so the page
 *   can say so instead of showing none
 */
export async function listConsoleGames(): Promise<ConsoleSystem[]> {
  let response: Response;
  try {
    response = await fetch(`${AGENT_URL}/games`, {
      signal: AbortSignal.timeout(GAMES_LIST_MS),
    });
  } catch (error) {
    // Nothing listens there (a TypeError): this screen has no helper.
    if (error instanceof TypeError) return [];
    throw error;
  }
  if (!response.ok) {
    throw new Error(`The console games didn't load (${response.status}).`);
  }
  const body = (await response.json()) as { systems?: ConsoleSystem[] };
  return body.systems ?? [];
}

/**
 * The helper's address for a game's box art (the family's own picture, or libretro's
 * free cover, kept on the Pi). Each part of the game's id is encoded on its own.
 */
export function consoleArtUrl(gameId: string): string {
  return `${AGENT_URL}/art/${gameId.split("/").map(encodeURIComponent).join("/")}`;
}

/** Starts a console game for a running session, with the wall's own sign-in. */
export async function playConsoleGame(
  sessionId: string,
  game: string,
): Promise<{ title: string; endsAt?: string | null }> {
  const token = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) ?? "";
  const response = await fetch(`${AGENT_URL}/play`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ sessionId, game }),
  });
  if (!response.ok) throw new Error(await messageOf(response));
  return (await response.json()) as { title: string; endsAt?: string | null };
}

/**
 * Opens a Learn site for a running Learn session in its own window over the kiosk (plan
 * PLAN-2026-12-13-learn-sites.md, phase 2), with the wall's own sign-in. The helper
 * checks the session with FamilyHub and closes the window when it ends, when someone taps
 * Back to hub twice in the helper's bar on the right, or when someone holds the top-right
 * corner for 3 seconds.
 */
export async function openLearnSite(
  sessionId: string,
): Promise<{ title: string; endsAt?: string | null }> {
  const token = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) ?? "";
  const response = await fetch(`${AGENT_URL}/learn/open`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ sessionId }),
  });
  if (!response.ok) throw new Error(await messageOf(response));
  return (await response.json()) as { title: string; endsAt?: string | null };
}

/** Closes the console game now. */
export async function stopConsoleGame(): Promise<void> {
  await fetch(`${AGENT_URL}/stop`, { method: "POST" });
}

/** Whether a console game is running on this screen. */
export async function agentStatus(): Promise<{
  playing: boolean;
  title?: string;
  endsAt?: string;
}> {
  const response = await fetch(`${AGENT_URL}/status`, {
    signal: AbortSignal.timeout(PROBE_MS),
  });
  return (await response.json()) as {
    playing: boolean;
    title?: string;
    endsAt?: string;
  };
}

/**
 * Whether this screen has the wall's helper (the Pi behind the wall). Phones and
 * laptops have none, so this answers false there after a short wait.
 */
export async function hasScreenHelper(): Promise<boolean> {
  try {
    const response = await fetch(`${AGENT_URL}/status`, {
      signal: AbortSignal.timeout(PROBE_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Puts the wall's screen to sleep now (the menu's Sleep row); a touch wakes it.
 * The Pi stays on, so games, timers and spoken messages carry on.
 */
export async function sleepScreen(): Promise<void> {
  const response = await fetch(`${AGENT_URL}/sleep`, { method: "POST" });
  if (!response.ok) {
    throw new Error(`The screen didn't go to sleep (${response.status}).`);
  }
}

/**
 * Wakes the wall's screen back up (when Dark at night ends in the morning).
 */
export async function wakeScreen(): Promise<void> {
  const response = await fetch(`${AGENT_URL}/wake`, { method: "POST" });
  if (!response.ok) {
    throw new Error(`The screen didn't wake up (${response.status}).`);
  }
}

/**
 * Turns the wall's Pi off (it has no sleep); its own power button starts it again.
 * The helper answers before it shuts down.
 */
export async function shutDownScreen(): Promise<void> {
  const response = await fetch(`${AGENT_URL}/shutdown`, { method: "POST" });
  if (!response.ok) {
    throw new Error(`The screen didn't turn off (${response.status}).`);
  }
}

export interface ScreenVolume {
  volume: number;
  muted: boolean;
}

/** Reads the wall Pi's current system volume (0–100) and mute state. */
export async function getScreenVolume(): Promise<ScreenVolume> {
  const response = await fetch(`${AGENT_URL}/volume`, {
    signal: AbortSignal.timeout(PROBE_MS),
  });
  if (!response.ok) {
    throw new Error(`Couldn't read volume (${response.status}).`);
  }
  return (await response.json()) as ScreenVolume;
}

/** Adjusts the wall Pi's system volume or mute state and returns the updated state. */
export async function setScreenVolume(opts: {
  volume?: number;
  delta?: number;
  muted?: boolean;
  toggleMute?: boolean;
  maxVolume?: number;
}): Promise<ScreenVolume> {
  const response = await fetch(`${AGENT_URL}/volume`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(opts),
  });
  if (!response.ok) {
    throw new Error(`Couldn't change volume (${response.status}).`);
  }
  return (await response.json()) as ScreenVolume;
}
