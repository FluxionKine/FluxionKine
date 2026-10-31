/**
 * Rounded frame: an outer rounded rectangle plus a reversed inner one (a hole).
 *
 * `radius` is the outer corner radius; the hole's corners are inset by the same
 * amount so the stroke keeps a constant thickness around the corner. When the
 * inset radius would go negative the hole falls back to square corners — the
 * only case where the stroke is not perfectly even, and it only happens for
 * radii at or below half the weight.
 *
 * The outer box is the anchor set: those are the four design keys the 0.5-grid
 * rule (ADR-014 D-03) checks.
 */

import { rect } from "@fluxionkine/geometry";
import type { Point } from "@fluxionkine/geometry";

import { reverseContour } from "./contour";
import { DEFAULT_WEIGHT } from "./points";
import type { ContourSpec } from "./types";

export interface FrameOptions {
  /** Outer box, left edge. */
  readonly x: number;
  /** Outer box, top edge. */
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Outer corner radius. Default 2 (spec §4.4: corner radii come from {1, 2}). */
  readonly radius?: number;
  /** Full stroke weight in user units. Default 2. */
  readonly weight?: number;
  /** Name used in validation reports. Default `"frame"`. */
  readonly name?: string;
}

/**
 * `[outer, hole]` contours, in that order.
 *
 * @throws {RangeError} for a non-positive weight, a box smaller than the weight,
 *   or a negative radius.
 */
export function frame(options: FrameOptions): readonly ContourSpec[] {
  const weight = options.weight ?? DEFAULT_WEIGHT;
  const half = weight / 2;
  const radius = options.radius ?? 2;
  const { x, y, width, height } = options;

  if (!Number.isFinite(weight) || weight <= 0) {
    throw new RangeError(`frame weight must be finite and > 0, received ${weight}`);
  }
  if (!Number.isFinite(radius) || radius < 0) {
    throw new RangeError(`frame radius must be finite and >= 0, received ${radius}`);
  }
  if (!Number.isFinite(width) || !Number.isFinite(height) || !(width > weight) || !(height > weight)) {
    throw new RangeError(
      `frame box ${width}x${height} must be larger than the ${weight}-unit weight on both axes`,
    );
  }

  const innerRadius = Math.max(0, radius - half);
  const name = options.name ?? "frame";
  const corners: readonly Point[] = [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ];

  return [
    {
      role: "outer",
      name: `${name} outer`,
      contour: rect(x, y, width, height, radius),
      anchors: corners,
    },
    {
      role: "hole",
      name: `${name} hole`,
      contour: reverseContour(rect(x + half, y + half, width - weight, height - weight, innerRadius)),
      anchors: corners,
    },
  ];
}
