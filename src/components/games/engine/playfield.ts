import { useCallback, useEffect, useRef } from "react";
import type { Point } from "./geometry";

/**
 * The play area of an action game: a world of fixed size in game units, drawn on a
 * canvas that fills its box on any screen. The world keeps its shape (letterboxed), so
 * the rules and the art are the same on a phone and on the 27" wall.
 */
export interface World {
  w: number;
  h: number;
}

/** How the world sits on the screen: game units to CSS pixels, and the margins. */
export interface Fit {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The largest scale at which the whole world fits the box, centred. */
export function fitWorld(width: number, height: number, world: World): Fit {
  const scale = Math.max(0, Math.min(width / world.w, height / world.h));
  return {
    scale,
    offsetX: (width - world.w * scale) / 2,
    offsetY: (height - world.h * scale) / 2,
  };
}

/** A screen position (a touch, a click) as a point in the world. */
export function toWorldPoint(
  clientX: number,
  clientY: number,
  rect: Rect,
  world: World,
): Point {
  const fit = fitWorld(rect.width, rect.height, world);
  if (fit.scale === 0) return { x: 0, y: 0 };
  return {
    x: (clientX - rect.left - fit.offsetX) / fit.scale,
    y: (clientY - rect.top - fit.offsetY) / fit.scale,
  };
}

/** Device pixels per CSS pixel to draw at: sharp, but at most 2 so the Pi keeps up. */
export function pixelRatio(devicePixelRatio: number | undefined): number {
  return Math.min(2, Math.max(1, devicePixelRatio ?? 1));
}

/**
 * A canvas that keeps itself the size of its box, a `draw` that paints in world units,
 * and `pointFrom` to place a pointer event in the world. Drawing does nothing where the
 * browser has no canvas (the tests), so the game's rules still run.
 */
export function usePlayfield(world: World) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  const fitRef = useRef<Fit>({ scale: 0, offsetX: 0, offsetY: 0 });
  const { w, h } = world;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const ratio = pixelRatio(window.devicePixelRatio);
      const cssWidth = canvas.clientWidth;
      const cssHeight = canvas.clientHeight;
      canvas.width = Math.round(cssWidth * ratio);
      canvas.height = Math.round(cssHeight * ratio);
      fitRef.current = fitWorld(cssWidth, cssHeight, { w, h });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [w, h]);

  const draw = useCallback((paint: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!contextRef.current) contextRef.current = canvas.getContext("2d");
    const ctx = contextRef.current;
    if (!ctx) return;
    const ratio = pixelRatio(window.devicePixelRatio);
    const { scale, offsetX, offsetY } = fitRef.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(
      ratio * scale,
      0,
      0,
      ratio * scale,
      ratio * offsetX,
      ratio * offsetY,
    );
    paint(ctx);
  }, []);

  const pointFrom = useCallback(
    (event: { clientX: number; clientY: number }): Point => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      return toWorldPoint(
        event.clientX,
        event.clientY,
        canvas.getBoundingClientRect(),
        { w, h },
      );
    },
    [w, h],
  );

  return { canvasRef, draw, pointFrom };
}
