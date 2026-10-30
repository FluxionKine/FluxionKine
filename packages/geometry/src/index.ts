/**
 * @fluxionkine/geometry — pure path math.
 *
 * No DOM, no time, no framework, no dependency on other FluxionKine packages
 * (ADR-004). Implementations land in milestone M2.
 */

export type Point = readonly [x: number, y: number];

/** Absolute, normalized path segment (arcs and quadratics become cubics). */
export type Segment =
  | { readonly type: "M"; readonly to: Point }
  | { readonly type: "L"; readonly to: Point }
  | { readonly type: "C"; readonly c1: Point; readonly c2: Point; readonly to: Point }
  | { readonly type: "Z" };

/** One closed sub-path. Winding sign distinguishes outer contours from holes. */
export interface Contour {
  readonly segments: readonly Segment[];
  readonly closed: boolean;
}

export interface Shape {
  readonly contours: readonly Contour[];
}

/** Fixed-count polygonal approximation of a contour, used by morph planning. */
export interface SampledContour {
  /** Interleaved x, y coordinates: [x0, y0, x1, y1, ...]. */
  readonly points: Float64Array;
  /** Positive = clockwise in SVG's y-down space. */
  readonly signedArea: number;
}
