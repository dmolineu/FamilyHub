/**
 * Brick Breaker: move the paddle to bounce the ball into a wall of bricks. Three balls;
 * clearing a wall builds the next one with a faster ball and a bonus. Where the ball
 * meets the paddle steers it. Pure state in game units (a 100 x 75 world). The ball
 * moves in small steps, each shorter than its radius, so even the fastest ball in the
 * longest frame can't pass through a brick or the paddle. `events` lists the sounds.
 */
import type { SoundName } from "@/lib/game-sound";
import { circleRectHit, clamp } from "../engine/geometry";

export const BRICK_WORLD = { w: 100, h: 75 } as const;
export const BALL_R = 1.2;
/** Units per ms at level 1: about a second and a quarter from bottom to top. */
export const BASE_SPEED = 0.06;
const MAX_SPEED = 0.1;
export const PADDLE_W = 18;
export const PADDLE_H = 2;
/** The paddle's top edge. */
export const PADDLE_Y = 69;
export const LIVES = 3;
/** Points for clearing a wall. */
export const LEVEL_BONUS = 100;
const COLS = 10;
const ROWS = 5;
const MARGIN = 2;
const GAP = 1;
const BRICK_H = 3.2;
const TOP = 8;
/** The steepest a paddle hit can send the ball, from straight up. */
const MAX_ANGLE = (60 * Math.PI) / 180;
/** How far to either side a launch may go, from straight up. */
const LAUNCH_SPREAD = (40 * Math.PI) / 180;

export interface Brick {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0 is the top row. */
  row: number;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Resting on the paddle, waiting to be launched. */
  stuck: boolean;
}

export interface BrickState {
  bricks: Brick[];
  rows: number;
  /** The paddle's centre. */
  paddleX: number;
  ball: Ball;
  lives: number;
  score: number;
  level: number;
  over: boolean;
  events: SoundName[];
}

/** The ball's speed on a level: 8% faster each wall, up to a limit. */
export function speedFor(level: number): number {
  return Math.min(MAX_SPEED, BASE_SPEED * 1.08 ** (level - 1));
}

function wall(): Brick[] {
  const w = (BRICK_WORLD.w - 2 * MARGIN - (COLS - 1) * GAP) / COLS;
  const bricks: Brick[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      bricks.push({
        id: row * COLS + col,
        x: MARGIN + col * (w + GAP),
        y: TOP + row * (BRICK_H + GAP),
        w,
        h: BRICK_H,
        row,
      });
    }
  }
  return bricks;
}

function onPaddle(paddleX: number): Ball {
  return { x: paddleX, y: PADDLE_Y - BALL_R - 0.1, vx: 0, vy: 0, stuck: true };
}

export function newBrickState(): BrickState {
  const paddleX = BRICK_WORLD.w / 2;
  return {
    bricks: wall(),
    rows: ROWS,
    paddleX,
    ball: onPaddle(paddleX),
    lives: LIVES,
    score: 0,
    level: 1,
    over: false,
    events: [],
  };
}

/** Moves the paddle's centre to `x`, kept on the table; a resting ball goes with it. */
export function movePaddle(state: BrickState, x: number): BrickState {
  const paddleX = clamp(x, PADDLE_W / 2, BRICK_WORLD.w - PADDLE_W / 2);
  return {
    ...state,
    paddleX,
    ball: state.ball.stuck ? onPaddle(paddleX) : state.ball,
  };
}

/** Sends a resting ball up, a little to one side or the other. */
export function launch(state: BrickState, rng: () => number): BrickState {
  if (state.over || !state.ball.stuck) return state;
  const angle = (rng() - 0.5) * LAUNCH_SPREAD;
  const speed = speedFor(state.level);
  return {
    ...state,
    ball: {
      ...state.ball,
      vx: speed * Math.sin(angle),
      vy: -speed * Math.cos(angle),
      stuck: false,
    },
    events: ["bounce"],
  };
}

/** Points for a brick: the top row is worth the most. */
function pointsFor(row: number): number {
  return (ROWS - row) * 10;
}

/** Moves time on: the ball flies, bounces and breaks bricks. */
export function tick(state: BrickState, dtMs: number): BrickState {
  if (state.over || state.ball.stuck) {
    return {
      ...state,
      ball: state.ball.stuck ? onPaddle(state.paddleX) : state.ball,
      events: [],
    };
  }
  let { x, y, vx, vy } = state.ball;
  let bricks = state.bricks;
  let { score, lives, level } = state;
  const events = new Set<SoundName>();
  const steps = Math.max(
    1,
    Math.ceil((Math.hypot(vx, vy) * dtMs) / (BALL_R * 0.5)),
  );
  const h = dtMs / steps;
  const paddle = {
    x: state.paddleX - PADDLE_W / 2,
    y: PADDLE_Y,
    w: PADDLE_W,
    h: PADDLE_H,
  };

  for (let i = 0; i < steps; i++) {
    x += vx * h;
    y += vy * h;

    if (x < BALL_R) {
      x = BALL_R;
      vx = Math.abs(vx);
      events.add("bounce");
    } else if (x > BRICK_WORLD.w - BALL_R) {
      x = BRICK_WORLD.w - BALL_R;
      vx = -Math.abs(vx);
      events.add("bounce");
    }
    if (y < BALL_R) {
      y = BALL_R;
      vy = Math.abs(vy);
      events.add("bounce");
    }

    if (vy > 0 && circleRectHit({ x, y }, BALL_R, paddle)) {
      const offset = clamp((x - state.paddleX) / (PADDLE_W / 2), -1, 1);
      const angle = offset * MAX_ANGLE;
      const speed = speedFor(level);
      vx = speed * Math.sin(angle);
      vy = -speed * Math.cos(angle);
      y = PADDLE_Y - BALL_R;
      events.add("bounce");
    }

    const brick = bricks.find((b) => circleRectHit({ x, y }, BALL_R, b));
    if (brick) {
      const normal = circleRectHit({ x, y }, BALL_R, brick);
      if (normal?.nx) vx = normal.nx * Math.abs(vx);
      if (normal?.ny) vy = normal.ny * Math.abs(vy);
      bricks = bricks.filter((b) => b.id !== brick.id);
      score += pointsFor(brick.row);
      events.add("brick");
      if (bricks.length === 0) {
        level += 1;
        score += LEVEL_BONUS;
        events.add("bonus");
        return {
          ...state,
          bricks: wall(),
          ball: onPaddle(state.paddleX),
          score,
          lives,
          level,
          events: [...events],
        };
      }
    }

    if (y > BRICK_WORLD.h + BALL_R) {
      lives -= 1;
      events.add("lose");
      return {
        ...state,
        bricks,
        ball: onPaddle(state.paddleX),
        score,
        lives,
        level,
        over: lives <= 0,
        events: [...events],
      };
    }
  }

  return {
    ...state,
    bricks,
    ball: { x, y, vx, vy, stuck: false },
    score,
    lives,
    level,
    events: [...events],
  };
}
