/**
 * Vector helpers, exact trigonometry and the arc → cubic rule.
 *
 * Everything here is a pure function of its arguments: no randomness, no clock,
 * no locale. `KAPPA` comes from geometry because the icon spec (§4.4) and the
 * committed `menu` / `close` files were both built with that exact truncated
 * constant — using `4/3 · tan(π/8)` here instead would change the last bit of
 * every cap control point and break the byte-for-byte migration test.
 */

import { KAPPA } from "@fluxionkine/geometry";
import type { Point, Segment } from "@fluxionkine/geometry";

/** Global stroke weight (spec §2.2, ADR-014 I-01: no family overrides). */
export const DEFAULT_WEIGHT: number = 2;

/** Degrees → radians. The old generator used `45 * DEG`; keep the same order. */
export const DEGREES_TO_RADIANS: number = Math.PI / 180;

const QUARTER_TURN: number = Math.PI / 2;

export function point(x: number, y: number): Point {
  return [x, y];
}

export function add(a: Point, b: Point): Point {
  return [a[0] + b[0], a[1] + b[1]];
}

export function subtract(a: Point, b: Point): Point {
  return [a[0] - b[0], a[1] - b[1]];
}

export function scale(vector: Point, factor: number): Point {
  return [vector[0] * factor, vector[1] * factor];
}

export function dot(a: Point, b: Point): number {
  return a[0] * b[0] + a[1] * b[1];
}

export function cross(a: Point, b: Point): number {
  return a[0] * b[1] - a[1] * b[0];
}

export function magnitude(vector: Point): number {
  return Math.hypot(vector[0], vector[1]);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Unit vector; the zero vector has no direction and is returned unchanged. */
export function normalize(vector: Point): Point {
  const length = magnitude(vector);
  if (!(length > 0)) {
    return [0, 0];
  }
  return [vector[0] / length, vector[1] / length];
}

/**
 * Cosine of an angle in degrees, exact on the axes.
 *
 * `Math.cos(Math.PI / 2)` is `6.123233995736766e-17`, not `0`; a rotation by a
 * multiple of 90° must not leak that noise into every coordinate it touches
 * (ADR-014 §7).
 */
export function cosDegrees(degrees: number): number {
  if (Number.isInteger(degrees)) {
    const quadrant = ((degrees % 360) + 360) % 360;
    if (quadrant % 90 === 0) {
      if (quadrant === 0) {
        return 1;
      }
      if (quadrant === 180) {
        return -1;
      }
      return 0;
    }
  }
  return Math.cos(degrees * DEGREES_TO_RADIANS);
}

/** Sine of an angle in degrees, exact on the axes (see `cosDegrees`). */
export function sinDegrees(degrees: number): number {
  if (Number.isInteger(degrees)) {
    const quadrant = ((degrees % 360) + 360) % 360;
    if (quadrant % 90 === 0) {
      if (quadrant === 90) {
        return 1;
      }
      if (quadrant === 270) {
        return -1;
      }
      return 0;
    }
  }
  return Math.sin(degrees * DEGREES_TO_RADIANS);
}

/** Point at `distance` from `centre`, `degrees` clockwise from +x (y-down). */
export function polar(centre: Point, degrees: number, radius: number): Point {
  return [
    centre[0] + radius * cosDegrees(degrees),
    centre[1] + radius * sinDegrees(degrees),
  ];
}

/** Rotates `p` by `degrees` about `about` (positive = clockwise on screen). */
export function rotatePoint(p: Point, degrees: number, about: Point): Point {
  const cos = cosDegrees(degrees);
  const sin = sinDegrees(degrees);
  const dx = p[0] - about[0];
  const dy = p[1] - about[1];
  return [about[0] + dx * cos - dy * sin, about[1] + dx * sin + dy * cos];
}

/** Mirrors `p` across the vertical (`flipX`) or horizontal (`flipY`) axis. */
export function mirrorPoint(p: Point, axis: "x" | "y", at: number): Point {
  return axis === "x" ? [2 * at - p[0], p[1]] : [p[0], 2 * at - p[1]];
}

/** Translates by `delta`. */
export function movePoint(p: Point, delta: Point): Point {
  return [p[0] + delta[0], p[1] + delta[1]];
}

/**
 * Control-point offset for one circular arc piece of `sweep` radians.
 *
 * The standard cubic approximation is `(4/3)·tan(α/4)·r`, which equals
 * `κ·r` at exactly 90°. Quarter turns therefore use geometry's `KAPPA`
 * verbatim, so caps keep the committed digits.
 */
function controlOffset(radius: number, sweep: number): number {
  if (Math.abs(Math.abs(sweep) - QUARTER_TURN) <= 1e-12) {
    return radius * KAPPA;
  }
  return radius * ((4 / 3) * Math.tan(sweep / 4));
}

/**
 * Circular arc as cubic segments, split so no piece exceeds 90°.
 *
 * Angles are radians, measured from +x and increasing clockwise on screen
 * (SVG's y-down space). A negative sweep walks the arc backwards, which is how
 * an arc band returns along its inner edge.
 *
 * @throws {RangeError} for a non-finite angle, a negative radius, or a sweep
 *   with more than one full turn.
 */
export function arcSegments(
  centre: Point,
  radius: number,
  startRadians: number,
  endRadians: number,
): Segment[] {
  if (!Number.isFinite(startRadians) || !Number.isFinite(endRadians)) {
    throw new RangeError("arc angles must be finite");
  }
  if (!Number.isFinite(radius) || radius < 0) {
    throw new RangeError(`arc radius must be finite and >= 0, received ${radius}`);
  }
  const sweep = endRadians - startRadians;
  if (Math.abs(sweep) > Math.PI * 2 + 1e-9) {
    throw new RangeError(`arc sweep must not exceed one turn, received ${sweep}`);
  }

  const pieces = Math.max(1, Math.ceil(Math.abs(sweep) / QUARTER_TURN - 1e-12));
  const step = sweep / pieces;
  const segments: Segment[] = [];
  let current = startRadians;

  for (let index = 0; index < pieces; index += 1) {
    const next = index === pieces - 1 ? endRadians : current + step;
    const p0: Point = [
      centre[0] + radius * Math.cos(current),
      centre[1] + radius * Math.sin(current),
    ];
    const p1: Point = [
      centre[0] + radius * Math.cos(next),
      centre[1] + radius * Math.sin(next),
    ];
    // The control points follow the direction of travel: a backwards sweep
    // (an arc band's inner edge) mirrors them, or the cubic bulges the wrong way.
    const piece = next - current;
    const offset = controlOffset(radius, Math.abs(piece)) * (piece < 0 ? -1 : 1);
    const c1: Point = [p0[0] - offset * Math.sin(current), p0[1] + offset * Math.cos(current)];
    const c2: Point = [p1[0] + offset * Math.sin(next), p1[1] - offset * Math.cos(next)];
    segments.push({ type: "C", c1, c2, to: p1 });
    current = next;
  }

  return segments;
}
