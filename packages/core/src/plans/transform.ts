/**
 * Transform plan (ADR-001, ADR-002, task card M3-06).
 *
 * Each component is interpolated linearly. `rotate` is in degrees and is
 * interpolated as-is: **v0.1 has no shortest-path adjustment** — going from
 * 350° to 10° takes the long way round (a later version may add shortest path).
 *
 * Out-of-range progress (ADR-002): per-component linear extrapolation, with
 * `scale` clamped to >= 0 on output (negative scale would flip the element).
 */

import type { MotionPlan, Transform2D } from "../types";

/** `from·(1 - t) + to·t`: exact at both endpoints, unlike `from + (to - from)·t`. */
const lerp = (from: number, to: number, t: number): number => from * (1 - t) + to * t;

/** Create a plan that interpolates the four 2D transform components. */
export function createTransformPlan(
  from: Transform2D,
  to: Transform2D,
): MotionPlan<Transform2D> {
  return {
    sample: (t: number): Transform2D => ({
      x: lerp(from.x, to.x, t),
      y: lerp(from.y, to.y, t),
      rotate: lerp(from.rotate, to.rotate, t),
      scale: Math.max(0, lerp(from.scale, to.scale, t)),
    }),
  };
}

/**
 * Serialize a transform for CSS. Fixed format:
 * `translate(Xpx, Ypx) rotate(Rdeg) scale(S)`.
 */
export function toCssTransform(t: Transform2D): string {
  return `translate(${t.x}px, ${t.y}px) rotate(${t.rotate}deg) scale(${t.scale})`;
}
