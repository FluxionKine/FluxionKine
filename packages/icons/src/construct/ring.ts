/**
 * Ring: outer circle plus a reversed inner circle (a hole).
 *
 * Both circles come from geometry's primitives, so the `κ` construction and the
 * start point (top of the circle, clockwise) are shared with the rest of the
 * engine rather than duplicated here. The hole is the outer circle reversed —
 * that keeps it exactly concentric at any weight.
 *
 * Start points are canonical for both contours (topmost, then leftmost), so the
 * ring never trips the start-point warning.
 */

import { circle } from "@fluxionkine/geometry";

import { reverseContour } from "./contour";
import { DEFAULT_WEIGHT } from "./points";
import type { ContourSpec } from "./types";
import type { Point } from "@fluxionkine/geometry";

export interface RingOptions {
  readonly centre: Point;
  /** Centreline radius: the ring is `weight` thick around this radius. */
  readonly radius: number;
  /** Full stroke weight in user units. Default 2. */
  readonly weight?: number;
  /** Name prefix used in validation reports. Default `"ring"`. */
  readonly name?: string;
}

/**
 * `[outer, hole]` contours, in that order.
 *
 * @throws {RangeError} when the weight is not positive, or when it is at least
 *   twice the centreline radius (no hole would be left).
 */
export function ring(options: RingOptions): readonly ContourSpec[] {
  const weight = options.weight ?? DEFAULT_WEIGHT;
  const half = weight / 2;
  const { centre, radius } = options;
  if (!Number.isFinite(weight) || weight <= 0) {
    throw new RangeError(`ring weight must be finite and > 0, received ${weight}`);
  }
  if (!Number.isFinite(radius) || !(radius - half > 0)) {
    throw new RangeError(`ring radius ${radius} must exceed half the weight (${half})`);
  }
  const name = options.name ?? "ring";
  return [
    {
      role: "outer",
      name: `${name} outer`,
      contour: circle(centre[0], centre[1], radius + half),
      anchors: [centre],
    },
    {
      role: "hole",
      name: `${name} hole`,
      contour: reverseContour(circle(centre[0], centre[1], radius - half)),
      anchors: [centre],
    },
  ];
}
