/**
 * Rounded frame: an outer rounded rectangle plus a reversed inner one (a hole).
 *
 * The box is the **centreline** box, exactly like `ring`'s radius: the weight
 * extends `weight / 2` either side, so the stroke is exactly `weight` thick on
 * every edge. (An "outer box" reading would make the stroke half the weight —
 * the two conventions cannot both hold, and the centreline is the one that
 * matches the other primitives.)
 *
 * `radius` is the centreline corner radius; the outer corners are `radius + hw`
 * and the hole's are `radius - hw`, which is the same "constant stroke width
 * around the corner" rule the ring uses. When the inset radius would go
 * negative the hole falls back to square corners.
 *
 * The box's four corners are the anchor set: those are the design keys the
 * 0.5-grid rule (ADR-014 D-03) checks.
 */

import { rect } from "@fluxionkine/geometry";
import type { Point } from "@fluxionkine/geometry";

import { reverseContour } from "./contour";
import { DEFAULT_WEIGHT } from "./points";
import type { ContourSpec } from "./types";

export interface FrameOptions {
  /** Centreline box, left edge. */
  readonly x: number;
  /** Centreline box, top edge. */
  readonly y: number;
  /** Centreline box width; the outer width is `width + weight`. */
  readonly width: number;
  /** Centreline box height; the outer height is `height + weight`. */
  readonly height: number;
  /** Centreline corner radius. Default 2 (spec §4.4: radii come from {1, 2}). */
  readonly radius?: number;
  /** Full stroke weight in user units. Default 2. */
  readonly weight?: number;
  /** Name used in validation reports. Default `"frame"`. */
  readonly name?: string;
  /**
   * `true` returns only the filled outer box (a solid variant of a frame, e.g.
   * `stop-solid`). The outline stays the two-contour ring.
   */
  readonly solid?: boolean;
  /**
   * Design keys for the 0.5-grid check. Defaults to the four centreline
   * corners; pass the centre when the frame is rotated into place, so the grid
   * rule checks the point the author actually placed.
   */
  readonly anchors?: readonly Point[];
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
      `frame centreline box ${width}x${height} must exceed the ${weight}-unit weight on both axes`,
    );
  }

  const outerRadius = radius + half;
  const innerRadius = Math.max(0, radius - half);
  const name = options.name ?? "frame";
  const corners: readonly Point[] = [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ];
  const anchors = options.anchors ?? corners;
  const corner = { kind: "frame" as const, radii: [radius] as readonly number[], angles: [] as readonly number[] };

  if (options.solid === true) {
    return [
      {
        role: "outer",
        name: `${name} outer`,
        contour: rect(x - half, y - half, width + weight, height + weight, outerRadius),
        anchors,
        corner,
      },
    ];
  }

  return [
    {
      role: "outer",
      name: `${name} outer`,
      contour: rect(x - half, y - half, width + weight, height + weight, outerRadius),
      anchors,
      corner,
    },
    {
      role: "hole",
      name: `${name} hole`,
      contour: reverseContour(rect(x + half, y + half, width - weight, height - weight, innerRadius)),
      anchors,
      corner,
    },
  ];
}
