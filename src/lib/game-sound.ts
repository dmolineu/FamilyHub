import { useGameSoundStore } from "@/stores/game-sound-store";

/**
 * The games' sound effects: short tones made with Web Audio, so there are no sound
 * files to download, cache or license. One audio context is made on the first sound,
 * which comes from a tap, as browsers require before they play anything.
 */
export type SoundName =
  | "slice"
  | "pop"
  | "bomb"
  | "bonk"
  | "bounce"
  | "brick"
  | "goal"
  | "lose"
  | "bonus";

type Wave = "sine" | "square" | "sawtooth" | "triangle";

/** One note: a wave sliding from one pitch to another, starting `at` seconds in. */
interface Note {
  wave: Wave;
  from: number;
  to: number;
  seconds: number;
  at?: number;
  volume?: number;
}

const SOUNDS: Record<SoundName, Note[]> = {
  slice: [
    { wave: "sawtooth", from: 1400, to: 300, seconds: 0.12, volume: 0.12 },
  ],
  pop: [{ wave: "sine", from: 700, to: 180, seconds: 0.09 }],
  bomb: [{ wave: "square", from: 140, to: 35, seconds: 0.45, volume: 0.3 }],
  bonk: [{ wave: "triangle", from: 320, to: 140, seconds: 0.11 }],
  bounce: [{ wave: "sine", from: 440, to: 440, seconds: 0.05, volume: 0.15 }],
  brick: [{ wave: "square", from: 660, to: 660, seconds: 0.06, volume: 0.12 }],
  goal: [
    { wave: "triangle", from: 523, to: 523, seconds: 0.1 },
    { wave: "triangle", from: 659, to: 659, seconds: 0.1, at: 0.1 },
    { wave: "triangle", from: 784, to: 784, seconds: 0.18, at: 0.2 },
  ],
  lose: [{ wave: "sawtooth", from: 320, to: 90, seconds: 0.35, volume: 0.15 }],
  bonus: [
    { wave: "sine", from: 784, to: 784, seconds: 0.08 },
    { wave: "sine", from: 1046, to: 1046, seconds: 0.14, at: 0.08 },
  ],
};

/** The loudest any sound gets; the wall's speakers are in the kitchen. */
const MASTER = 0.25;
/** The same sound again within this many ms is skipped (ten bricks in one frame). */
const REPEAT_MS = 30;

let context: AudioContext | null = null;
const lastPlayed = new Map<SoundName, number>();

function audioContext(): AudioContext | null {
  if (context) return context;
  const Ctor = (globalThis as { AudioContext?: typeof AudioContext })
    .AudioContext;
  if (typeof Ctor !== "function") return null;
  context = new Ctor();
  return context;
}

/** Plays a sound effect unless this device muted the games. */
export function playSound(name: SoundName): void {
  if (useGameSoundStore.getState().muted) return;
  const now = performance.now();
  const last = lastPlayed.get(name);
  if (last !== undefined && now - last < REPEAT_MS) return;
  const ctx = audioContext();
  if (!ctx) return;
  lastPlayed.set(name, now);
  if (ctx.state === "suspended") void ctx.resume();
  const start = ctx.currentTime;
  for (const note of SOUNDS[name]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const begin = start + (note.at ?? 0);
    const end = begin + note.seconds;
    osc.type = note.wave;
    osc.frequency.setValueAtTime(note.from, begin);
    osc.frequency.exponentialRampToValueAtTime(note.to, end);
    gain.gain.setValueAtTime(MASTER * (note.volume ?? 0.2) * 4, begin);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(begin);
    osc.stop(end);
  }
}

/** @internal Test-only: forget the audio context and the repeat clock. */
export function resetGameSound(): void {
  context = null;
  lastPlayed.clear();
}
