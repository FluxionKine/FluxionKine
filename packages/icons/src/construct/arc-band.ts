/**
 * Arc band: a circular arc swept into a band with round caps.
 *
 * `radius` is the band's centreline; the weight extends `weight / 2` either
 * side. Both caps are semicircles centred on the centreline's endpoints, so the
 * end of the band is exactly round — the same construction the pill uses, bent
 * along a curve. Sweeps are split into pieces of at most 90° so the cubic
 * approximation error stays where the spec's `κ` puts it (< 0.03 % of the
 * radius).
 *
 * Angles are degrees, measured from +x, and the band runs from `startAngle` to
 * `endAngle` with **increasing** angle — which is clockwise on screen, because
 * the y axis points down. That is what keeps every outer contour positive.
 *
 * The start point is the outer tangent point at `startAngle` (ADR-014 D-04).
 */

import type { Point, Segment } from "@fluxionkine/geometry";

import { closedContour } from "./contour";
import { DEGREES_TO_RADIANS, DEFAULT_WEIGHT, arcSegments, polar } from "./points";
import type { ContourSpec } from "./types";

const HALF_TURN: number = Math.PI;

export interface ArcBandOptions {
  readonly centre: Point;
  /** Centreline radius in user units. */
  readonly radius: number;
  /** Degrees; the sweep must be positive. */
  readonly startAngle: number;
  /** Degrees; must be greater than `startAngle` by at most one turn. */
  readonly endAngle: number;
  /** Full stroke weight in user units. Default 2. */
  readonly weight?: number;
  /** Name used in validation reports. Default `"arc band"`. */
  readonly name?: string;
  /**
   * Design keys for the 0.5-grid check (ADR-014 D-03). Defaults to the centre
   * and the two centreline endpoints; pass the pivot when the band is rotated
   * into place, so the grid rule checks where the author attached it.
   */
  readonly anchors?: readonly Point[];
}

/**
 * One arc band contour, clockwise.
 *
 * @throws {RangeError} for a non-positive sweep, a sweep above one turn, a
 *   non-finite radius, or a weight that reaches the centreline (the band would
 *   fold through the centre and self-intersect).
 */
export function arcBand(options: ArcBandOptions): ContourSpec {
  const weight = options.weight ?? DEFAULT_WEIGHT;
  const half = weight / 2;
  const { centre, radius } = options;
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new RangeError(`arc band radius must be finite and > 0, received ${radius}`);
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    throw new RangeError(`arc band weight must be finite and > 0, received ${weight}`);
  }
  const outerRadius = radius + half;
  const innerRadius = radius - half;
  if (!(innerRadius > 0)) {
    throw new RangeError(
      `arc band weight ${weight} reaches the centreline of radius ${radius}; the band would fold`,
    );
  }

  const sweep = options.endAngle - options.startAngle;
  if (!(sweep > 0) || sweep > 360) {
    throw new RangeError(`arc band sweep must be in (0, 360] degrees, received ${sweep}`);
  }

  const start = options.startAngle * DEGREES_TO_RADIANS;
  const end = options.endAngle * DEGREES_TO_RADIANS;
  const startCentre: Point = polar(centre, options.startAngle, radius);
  const endCentre: Point = polar(centre, options.endAngle, radius);

  const segments: Segment[] = [
    { type: "M", to: polar(centre, options.startAngle, outerRadius) },
    ...arcSegments(centre, outerRadius, start, end),
    // End cap: outer edge → inner edge, bulging along the direction of travel.
    ...arcSegments(endCentre, half, end, end + HALF_TURN),
    ...arcSegments(centre, innerRadius, end, start),
    // Start cap: inner edge → outer edge, bulging against the direction of travel.
    ...arcSegments(startCentre, half, start + HALF_TURN, start + HALF_TURN * 2),
    { type: "Z" },
  ];

  return {
    role: "outer",
    name: options.name ?? "arc band",
    contour: closedContour(segments),
    anchors: options.anchors ?? [centre, startCentre, endCentre],
  };
}

export interface ArcBandThroughOptions {
  readonly centre: Point;
  /** Centreline radius; both endpoints must lie on it. */
  readonly radius: number;
  /** Centreline start point, on the circle. */
  readonly from: Point;
  /** Centreline end point, on the circle. Swept clockwise from `from`. */
  readonly to: Point;
  /** Full stroke weight in user units. Default 2. */
  readonly weight?: number;
  /** Name used in validation reports. Default `"arc band"`. */
  readonly name?: string;
}

/** Degrees of a point on a circle, relative to its centre. */
function angleOf(centre: Point, point: Point): number {
  return (Math.atan2(point[1] - centre[1], point[0] - centre[0]) * 180) / Math.PI;
}

/**
 * An arc band described by its two centreline endpoints instead of its angles.
 *
 * Icons think in endpoints ("the shackle rises from (8, 10.5)"), and deriving the
 * angle from the point keeps the endpoint exactly where the author put it — a
 * rounded literal like `216.87` would land the cap a fraction off the grid.
 * The sweep is the clockwise one (increasing angle) from `from` to `to`.
 *
 * @throws {RangeError} when either endpoint is not on the circle, or when the
 *   endpoints coincide.
 */
export function arcBandThrough(options: ArcBandThroughOptions): ContourSpec {
  const tolerance = 1e-6;
  for (const [label, point] of [
    ["from", options.from],
    ["to", options.to],
  ] as const) {
    const distance = Math.hypot(point[0] - options.centre[0], point[1] - options.centre[1]);
    if (Math.abs(distance - options.radius) > tolerance) {
      throw new RangeError(
        `arc band ${label} (${point[0]}, ${point[1]}) is ${distance} from the centre, expected ${options.radius}`,
      );
    }
  }
  const start = angleOf(options.centre, options.from);
  const rawSweep = (((angleOf(options.centre, options.to) - start) % 360) + 360) % 360;
  if (rawSweep === 0) {
    throw new RangeError("arc band endpoints coincide");
  }
  const band: ArcBandOptions = {
    centre: options.centre,
    radius: options.radius,
    startAngle: start,
    endAngle: start + rawSweep,
    ...(options.weight === undefined ? {} : { weight: options.weight }),
    ...(options.name === undefined ? {} : { name: options.name }),
  };
  return arcBand(band);
}
