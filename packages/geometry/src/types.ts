/**
 * Public geometry types.
 *
 * These live in their own module so implementation modules can import them
 * without creating an import cycle through `index.ts` (the package entry
 * re-exports everything here). The public surface is unchanged: consumers still
 * do `import type { Shape } from "@fluxionkine/geometry"`.
 */

/** A 2D point in SVG user units (`y` grows downwards). */
export type Point = readonly [x: number, y: number];

/** Absolute, normalized path segment (arcs and quadratics become cubics). */
export type Segment =
  | { readonly type: "M"; readonly to: Point }
  | { readonly type: "L"; readonly to: Point }
  | { readonly type: "C"; readonly c1: Point; readonly c2: Point; readonly to: Point }
  | { readonly type: "Z" };

/**
 * One sub-path. Winding sign distinguishes outer contours from holes.
 *
 * Closed contours end with a `Z` segment; `closed` mirrors that flag for
 * convenience. Contours are never dropped: a sub-path that carries no drawable
 * segment (a lone `moveto`, e.g. `M35.9,32.5`) is kept as an empty contour with
 * `degenerate: true` so callers can count and report it.
 */
export interface Contour {
  readonly segments: readonly Segment[];
  readonly closed: boolean;
  /** `true` when the sub-path has no drawable segment and therefore no geometry. */
  readonly degenerate: boolean;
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
  /**
   * Arc length of the resolved contour in user units.
   *
   * Computed from the internal polyline approximation; the error is bounded by
   * `ARC_LENGTH_TOLERANCE` (1e-4) times the perimeter — see `sample/resample.ts`.
   */
  readonly arcLength: number;
  /**
   * `true` when the contour has no length (empty or zero-length). In that case
   * `points` repeats a single position `n` times and `arcLength` is `0`.
   */
  readonly degenerate: boolean;
}
