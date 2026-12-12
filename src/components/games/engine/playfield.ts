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
 * A picture of the parts of a game that rarely change, painted again only when its key
 * changes. Copying it each frame is far cheaper on the wall's Pi than drawing those parts
 * again: Brick Breaker went from 30 to 60 fps (2026-12-11). `make` gives a canvas of a
 * size, or null where the browser has none (the tests).
 */
export class StillLayer {
  private image: CanvasImageSource | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private size = "";
  private key: string | null = null;

  private readonly make: (
    w: number,
    h: number,
  ) => { image: CanvasImageSource; ctx: CanvasRenderingContext2D } | null;

  constructor(
    make: (
      w: number,
      h: number,
    ) => { image: CanvasImageSource; ctx: CanvasRenderingContext2D } | null,
  ) {
    this.make = make;
  }

  /** The picture for `key` at this size, painting it first if the key or size changed. */
  get(
    key: string,
    w: number,
    h: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): CanvasImageSource | null {
    const size = `${w}x${h}`;
    if (size !== this.size) {
      const made = this.make(w, h);
      this.image = made?.image ?? null;
      this.ctx = made?.ctx ?? null;
      this.size = size;
      this.key = null;
    }
    if (!this.ctx || !this.image) return null;
    if (key !== this.key) {
      paint(this.ctx);
      this.key = key;
    }
    return this.image;
  }
}

function makeLayerCanvas(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  return ctx ? { image: canvas, ctx } : null;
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

  const layerRef = useRef<StillLayer | null>(null);

  /**
   * Paints a frame in two parts: `still` into a cached picture, painted again only when
   * `stillKey` (or the screen's size) changes, then copied; `moving` on top, every frame.
   */
  const drawLayers = useCallback(
    (
      stillKey: string,
      still: (ctx: CanvasRenderingContext2D) => void,
      moving: (ctx: CanvasRenderingContext2D) => void,
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (!contextRef.current) contextRef.current = canvas.getContext("2d");
      const ctx = contextRef.current;
      if (!ctx) return;
      const ratio = pixelRatio(window.devicePixelRatio);
      const { scale, offsetX, offsetY } = fitRef.current;
      const t = [
        ratio * scale,
        0,
        0,
        ratio * scale,
        ratio * offsetX,
        ratio * offsetY,
      ] as const;
      if (!layerRef.current) layerRef.current = new StillLayer(makeLayerCanvas);
      const image = layerRef.current.get(
        `${stillKey}|${t.join(",")}`,
        canvas.width,
        canvas.height,
        (layer) => {
          layer.setTransform(1, 0, 0, 1, 0, 0);
          layer.clearRect(0, 0, canvas.width, canvas.height);
          layer.setTransform(...t);
          still(layer);
        },
      );
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (image) {
        // "copy" replaces every pixel, so no separate clear is needed.
        ctx.globalCompositeOperation = "copy";
        ctx.drawImage(image, 0, 0);
        ctx.globalCompositeOperation = "source-over";
        ctx.setTransform(...t);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(...t);
        still(ctx);
      }
      moving(ctx);
    },
    [],
  );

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

  return { canvasRef, draw, drawLayers, pointFrom };
}
