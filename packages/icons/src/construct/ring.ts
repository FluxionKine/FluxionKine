/**
 * Ring: outer circle plus a reversed inner circle (a hole), and its degenerate
 * sibling `disc` — a filled circle with no hole.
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
import type { Point } from "@fluxionkine/geometry";

import { reverseContour } from "./contour";
import { DEFAULT_WEIGHT } from "./points";
import type { ContourSpec } from "./types";

export interface RingOptions {
  readonly centre: Point;
  /** Centreline radius: the ring is `weight` thick around this radius. */
  readonly radius: number;
  /** Full stroke weight in user units. Default 2. */
  readonly weight?: number;
  /** Name prefix used in validation reports. Default `"ring"`. */
  readonly name?: string;
  /**
   * `true` returns the filled disc only (a solid variant of a ring). The
   * outline stays the two-contour ring.
   */
  readonly solid?: boolean;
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
  if (options.solid === true) {
    return [
      {
        role: "outer",
        name: `${name} disc`,
        contour: circle(centre[0], centre[1], radius + half),
        anchors: [centre],
      },
    ];
  }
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

export interface DiscOptions {
  readonly centre: Point;
  readonly radius: number;
  /** Name used in validation reports. Default `"disc"`. */
  readonly name?: string;
  /** `"hole"` reverses the circle so it punches out of an enclosing contour. */
  readonly role?: "outer" | "hole";
}

/**
 * A filled circle: the bullet of `info`, the clapper of `bell`, the hub of
 * `settings` (as a hole).
 *
 * Below roughly `weight` radius a hole would be thinner than the minimum
 * feature (spec §2.2), so a dot is a disc and not a ring.
 *
 * @throws {RangeError} when the radius is not positive and finite.
 */
export function disc(options: DiscOptions): ContourSpec {
  const { centre, radius } = options;
  if (!Number.isFinite(radius) || !(radius > 0)) {
    throw new RangeError(`disc radius must be finite and > 0, received ${radius}`);
  }
  const role = options.role ?? "outer";
  const outline = circle(centre[0], centre[1], radius);
  return {
    role,
    name: options.name ?? "disc",
    contour: role === "hole" ? reverseContour(outline) : outline,
    anchors: [centre],
  };
}
