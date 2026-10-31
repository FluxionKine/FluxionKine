/**
 * Morph-quality metrics: the numbers the icon-set gate is allowed to judge.
 *
 * The morph invariant tests only prove a frame is *valid* — finite coordinates,
 * parsable path data, the intended contour count. They say nothing about
 * whether the frame is *good*. This module turns "good" into five measurements
 * (second-phase plan §Q2, plus the A5 merge with ADR-016):
 *
 * - `inkRatio` — the frame's true covered area divided by the linear
 *   interpolation of both end frames' areas. Measured by rasterising the
 *   nonzero-filled silhouette on an 8x supersampled 24x24 grid, because a sum
 *   of signed contour areas counts a same-direction overlap twice: the two arms
 *   of ✕ would read as twice the ink they actually cover.
 * - `selfIntersections` — line-segment crossings inside a single contour.
 * - `windingFlips` — contours whose mid-frame signed-area sign disagrees with
 *   both ends (a contour that turns inside out between two valid frames).
 * - `maxPointTravel` — the largest displacement of one sample point from its
 *   t = 0 position, as a fraction of the 24-unit canvas.
 * - `angularMonotonicity` — the Procrustes angle of each paired contour over
 *   `t`, unwrapped, must be monotone and end within 5° of the rotation-optimal
 *   fit. This is the metric `inkRatio` cannot express: a 180° chevron reads
 *   0.98 whether it turns or slides across (ADR-016 B1).
 *
 * Everything here is a pure function of geometry and plans: no `fs`, no DOM, no
 * clock, no randomness, no `@fluxionkine/core` dependency. Two calls with the
 * same inputs return byte-identical JSON, which is what lets the evidence sheet
 * and the gate share one code path.
 *
 * The canvas is the icon's 24x24 user-unit box. Coverage outside it is clipped
 * (that is what a viewer sees), and every frame of a pair — including t = 0 and
 * t = 1 — is measured by the same rasteriser, so the ratio compares like with
 * like.
 */

import { parsePathData, resampleContour, signedArea } from "@fluxionkine/geometry";
import type { Contour, Point, Shape } from "@fluxionkine/geometry";
import { createMorphPlan } from "@fluxionkine/morph";
import type {
  ContourLink,
  MorphOptions,
  MorphOutput,
  MorphPlan,
  MorphRotation,
  MorphSampling,
} from "@fluxionkine/morph";

import type { ComposedShape } from "./construct/types";
import { pathDataOf } from "./write";

/** The icon canvas, in user units (ADR-014: `viewBox="0 0 24 24"`). */
export const QUALITY_CANVAS_SIZE: number = 24;

/** Subpixel samples per user unit per axis: the 8x supersampling §Q2 asks for. */
export const QUALITY_OVERSAMPLE: number = 8;

/** Raster grid size per axis: `24 * 8 = 192` subpixels. */
export const QUALITY_RASTER_SIZE: number = QUALITY_CANVAS_SIZE * QUALITY_OVERSAMPLE;

/** One subpixel's area, in square user units: `(1/8)² = 1/64`. */
export const QUALITY_SUBPIXEL_AREA: number = 1 / (QUALITY_OVERSAMPLE * QUALITY_OVERSAMPLE);

/**
 * Chords per cubic when flattening for the raster.
 *
 * 16 keeps the chord sagitta of a 24-unit-radius quarter arc under 0.03 user
 * units — a quarter of one subpixel — so the chord approximation moves the
 * measured area by well under 0.5 %, far below the gate's tolerance.
 */
export const QUALITY_CUBIC_STEPS: number = 16;

/**
 * Points per contour for the self-intersection test.
 *
 * Matches the validator's rule 7 sampling so "a contour crosses itself" means
 * the same thing in both reports; 64 points are also cheap enough to run on
 * every frame of every pair.
 */
export const QUALITY_INTERSECTION_SAMPLES: number = 64;

/**
 * The four modes the gate measures, in fixed order: fixed/adaptive sampling
 * crossed with polyline/bezier output.
 */
export const QUALITY_MODES: readonly MorphOptions[] = [
  { samples: 64, sampling: "fixed", output: "polyline" },
  { samples: 64, sampling: "fixed", output: "bezier" },
  { samples: 64, sampling: "adaptive", output: "polyline" },
  { samples: 64, sampling: "adaptive", output: "bezier" },
];

/** The seven in-between progress values, in fixed order. */
export const QUALITY_T_VALUES: readonly number[] = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];

/** One measured frame. Plain numbers, so the whole report is JSON-serialisable. */
export interface FrameQuality {
  /** Progress the frame was sampled at (`QUALITY_T_VALUES` member). */
  readonly t: number;
  /** True covered area over the interpolated endpoint area. `1` when both ends are empty. */
  readonly inkRatio: number;
  /** Total segment crossings inside single contours, summed over contours. */
  readonly selfIntersections: number;
  /** Contours whose mid-frame winding sign disagrees with both non-empty ends. */
  readonly windingFlips: number;
  /** Largest sample-point displacement from t = 0, divided by the canvas size. */
  readonly maxPointTravel: number;
}

/** One sampling/output mode: the same seven frames, measured the same way. */
export interface ModeQuality {
  readonly sampling: MorphSampling;
  readonly output: MorphOutput;
  readonly frames: readonly FrameQuality[];
}

/** One unwrapped Procrustes-angle sample of a frame relative to `t = 0`. */
export interface AngleSample {
  readonly t: number;
  readonly degrees: number;
}

/**
 * `angularMonotonicity` for one paired contour (ADR-016 B1, formalised by A5).
 *
 * `inkRatio` cannot tell "turning" from "sliding across": the chevron swap
 * reads 0.98 either way. This metric samples the Procrustes angle of the frame
 * against its `t = 0` ring, unwraps it, and checks two things:
 *
 * - `monotone`: the angle never moves backwards (a shape that flips and flips
 *   back fails);
 * - `errorDegrees`: the angle at `t = 1` is within
 *   `ANGULAR_TOLERANCE_DEGREES` of the **rotation-optimal** fit between the two
 *   endpoints. That is the B1 definition: a frame that slides instead of
 *   turning ends at the translation-optimal angle and misses the rotation fit
 *   by 6–7 degrees on the pair the engine's `rotation: "auto"` is meant to fix.
 */
export interface AngularQuality {
  /** Index in the plan's output order, which is the correspondence link order. */
  readonly link: number;
  /** Rotation-optimal turn between the two endpoints, in degrees. */
  readonly expectedDegrees: number;
  /** Angle measured at `t = 1` against `t = 0`, in degrees. */
  readonly measuredDegrees: number;
  /** `|measured - expected|`, in degrees. */
  readonly errorDegrees: number;
  /** No step reverses direction and the total error is within tolerance. */
  readonly monotone: boolean;
  readonly samples: readonly AngleSample[];
}

/** One morph pair in all four modes, plus its angular verdict when it rotates. */
export interface PairQuality {
  readonly from: string;
  readonly to: string;
  readonly modes: readonly ModeQuality[];
  /** Empty unless the pair declares `rotation: "auto"` and has paired links. */
  readonly angular: readonly AngularQuality[];
}

/**
 * The manifest entry the aggregate needs.
 *
 * `contourMap` is the explicit correspondence table (ADR-015): it is handed to
 * `createMorphPlan` as `correspondence`, so the gate measures the frames the
 * app actually renders — one output contour per link, in link order, with
 * disappearing / appearing contours collapsing onto their own centroid.
 */
export interface QualityPair {
  readonly from: string;
  readonly to: string;
  readonly contourMap: readonly ContourLink[];
  /**
   * ADR-016 mode the manifest declares for this pair. `"auto"` turns matched
   * contours; the angular gate only judges pairs that declare it.
   */
  readonly rotation?: MorphRotation;
}

/** Aggregate options; the modes default to `QUALITY_MODES`. */
export interface QualityOptions {
  /** Points per contour for `"fixed"` sampling; defaults to each mode's value. */
  readonly samples?: number;
}

/** Per-contour sample points of one frame, in contour order. */
export type ContourAnchors = readonly (readonly Point[])[];

// ── Gate contract (thresholds recorded in ADR-014's revision log) ───────────

/**
 * Stable rule ids. The gate, the evidence sheet and ADR-014 key on these
 * strings, so renaming one is a breaking change for the review packet.
 */
export const QUALITY_RULE_IDS: {
  readonly inkRatio: string;
  readonly selfIntersection: string;
  readonly windingFlips: string;
  readonly pointTravel: string;
  readonly angularMonotonicity: string;
} = {
  inkRatio: "quality.ink-ratio",
  selfIntersection: "quality.self-intersection",
  windingFlips: "quality.winding-flips",
  pointTravel: "quality.point-travel",
  angularMonotonicity: "quality.angular-monotonicity",
};

/** Tolerance from the B1 definition: total turn within 5 degrees of the fit. */
export const ANGULAR_TOLERANCE_DEGREES: number = 5;

/** One threshold per rule; `selfIntersections` / `windingFlips` are counts. */
export interface QualityThresholds {
  readonly inkRatioMin: number;
  readonly inkRatioMax: number;
  readonly selfIntersections: number;
  readonly windingFlips: number;
  /** Largest allowed `maxPointTravel` (fraction of the 24-unit canvas). */
  readonly maxPointTravel: number;
  /** Largest allowed `angularMonotonicity.errorDegrees`. */
  readonly angularToleranceDegrees: number;
}

/**
 * The gate thresholds, calibrated from the pilot's measured frames.
 *
 * Six pairs × four modes × seven `t` values were measured with the manifest's
 * explicit correspondence table (the full table is
 * `docs/evidence/icons/quality.md`), then each threshold was set with headroom
 * over the worst measured frame — see ADR-014's revision log for the numbers
 * and the reasoning behind each bound.
 */
export const QUALITY_THRESHOLDS: QualityThresholds = {
  inkRatioMin: 0.8,
  inkRatioMax: 1.15,
  selfIntersections: 0,
  windingFlips: 0,
  maxPointTravel: 0.45,
  angularToleranceDegrees: ANGULAR_TOLERANCE_DEGREES,
};

/** One threshold breach, in a deterministic order (pair, mode, `t`, rule). */
export interface QualityViolation {
  /** `QUALITY_RULE_IDS` member. */
  readonly rule: string;
  readonly from: string;
  readonly to: string;
  readonly sampling: MorphSampling;
  readonly output: MorphOutput;
  readonly t: number;
  /** The measured value that broke the threshold. */
  readonly value: number;
  /** Human-readable limit, e.g. `inkRatio 1.5000 is outside [0.8, 1.15]`. */
  readonly message: string;
}

/**
 * Every threshold breach in the given reports, in report → mode → frame → rule
 * order, so the gate can compare the list with its waiver table and print a
 * stable diff when it fails.
 */
export function qualityViolations(
  reports: readonly PairQuality[],
  thresholds: QualityThresholds = QUALITY_THRESHOLDS,
): readonly QualityViolation[] {
  const violations: QualityViolation[] = [];
  for (const report of reports) {
    for (const mode of report.modes) {
      for (const frame of mode.frames) {
        const base = {
          from: report.from,
          to: report.to,
          sampling: mode.sampling,
          output: mode.output,
          t: frame.t,
        };
        if (frame.inkRatio < thresholds.inkRatioMin || frame.inkRatio > thresholds.inkRatioMax) {
          violations.push({
            rule: QUALITY_RULE_IDS.inkRatio,
            ...base,
            value: frame.inkRatio,
            message: `inkRatio ${frame.inkRatio.toFixed(4)} is outside [${thresholds.inkRatioMin}, ${thresholds.inkRatioMax}]`,
          });
        }
        if (frame.selfIntersections > thresholds.selfIntersections) {
          violations.push({
            rule: QUALITY_RULE_IDS.selfIntersection,
            ...base,
            value: frame.selfIntersections,
            message: `${frame.selfIntersections} self-intersections (limit ${thresholds.selfIntersections})`,
          });
        }
        if (frame.windingFlips > thresholds.windingFlips) {
          violations.push({
            rule: QUALITY_RULE_IDS.windingFlips,
            ...base,
            value: frame.windingFlips,
            message: `${frame.windingFlips} winding flips (limit ${thresholds.windingFlips})`,
          });
        }
        if (frame.maxPointTravel > thresholds.maxPointTravel) {
          violations.push({
            rule: QUALITY_RULE_IDS.pointTravel,
            ...base,
            value: frame.maxPointTravel,
            message: `maxPointTravel ${frame.maxPointTravel.toFixed(4)} exceeds ${thresholds.maxPointTravel}`,
          });
        }
      }
    }
    for (const angular of report.angular) {
      if (!angular.monotone || angular.errorDegrees > thresholds.angularToleranceDegrees) {
        violations.push({
          rule: QUALITY_RULE_IDS.angularMonotonicity,
          from: report.from,
          to: report.to,
          sampling: "fixed",
          output: "polyline",
          t: 1,
          value: angular.errorDegrees,
          message: `link ${angular.link}: ${angular.monotone ? "monotone" : "not monotone"}, angle error ${angular.errorDegrees.toFixed(3)} degrees (limit ${thresholds.angularToleranceDegrees})`,
        });
      }
    }
  }
  return violations;
}


// ── Flattening ──────────────────────────────────────────────────────────────

/** One cubic Bézier point at `u` in `[0, 1]`. */
function cubicPoint(p0: Point, c1: Point, c2: Point, p3: Point, u: number): Point {
  const v = 1 - u;
  const a = v * v * v;
  const b = 3 * v * v * u;
  const c = 3 * v * u * u;
  const d = u * u * u;
  return [
    a * p0[0] + b * c1[0] + c * c2[0] + d * p3[0],
    a * p0[1] + b * c1[1] + c * c2[1] + d * p3[1],
  ];
}

/**
 * Flattens one contour to its vertex ring, closing edge implicit.
 *
 * Lines keep their vertices exactly; cubics are split into
 * `QUALITY_CUBIC_STEPS` chords. `Z` adds nothing because the ring is closed by
 * the rasteriser / intersection test.
 */
function flattenContour(contour: Contour): Point[] {
  const points: Point[] = [];
  let current: Point = [0, 0];
  let started = false;

  for (const segment of contour.segments) {
    switch (segment.type) {
      case "M":
        points.push(segment.to);
        current = segment.to;
        started = true;
        break;
      case "L":
        points.push(segment.to);
        current = segment.to;
        started = true;
        break;
      case "C":
        if (started) {
          for (let step = 1; step < QUALITY_CUBIC_STEPS; step += 1) {
            points.push(cubicPoint(current, segment.c1, segment.c2, segment.to, step / QUALITY_CUBIC_STEPS));
          }
        }
        points.push(segment.to);
        current = segment.to;
        started = true;
        break;
      case "Z":
        break;
    }
  }

  return points;
}

// ── Raster coverage (nonzero fill, 8x supersampling) ────────────────────────

/** One non-horizontal edge, normalised so `y0 < y1`; `direction` is its y-sign. */
interface RasterEdge {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** `+1` when the contour ran downwards, `-1` upwards. Nonzero only needs "not 0". */
  readonly direction: number;
}

/** All non-horizontal edges of a shape, as one fill path. */
function rasterEdges(shape: Shape): RasterEdge[] {
  const edges: RasterEdge[] = [];
  for (const contour of shape.contours) {
    const points = flattenContour(contour);
    const count = points.length;
    if (count < 2) {
      continue;
    }
    for (let index = 0; index < count; index += 1) {
      const from = points[index];
      const to = points[(index + 1) % count];
      if (from === undefined || to === undefined || from[1] === to[1]) {
        // Horizontal edges never cross a scanline's centre.
        continue;
      }
      if (to[1] > from[1]) {
        edges.push({ x0: from[0], y0: from[1], x1: to[0], y1: to[1], direction: 1 });
      } else {
        edges.push({ x0: to[0], y0: to[1], x1: from[0], y1: from[1], direction: -1 });
      }
    }
  }
  return edges;
}

/**
 * True covered area of one frame, in square user units.
 *
 * 8x supersampling: the 24x24 canvas becomes a 192x192 grid, each subpixel
 * centre is a sample, and a subpixel counts when the nonzero winding number at
 * its centre is not zero. Subpixel row centres are swept, edge crossings are
 * sorted by x, and the winding number is accumulated between crossings — the
 * same rule a renderer applies, so same-direction overlapping contours are a
 * union and reversed contours punch holes.
 *
 * The result is `coveredSubpixels / 64`; coverage outside `[0, 24]²` is
 * clipped, because that is what the icon actually shows.
 */
export function coveredArea(shape: Shape): number {
  const edges = rasterEdges(shape);
  if (edges.length === 0) {
    return 0;
  }

  // Bucket every edge into the subpixel rows whose centre y it spans. A row's
  // centre is `(row + 0.5) / 8`; the half-open rule keeps a vertex shared by
  // two edges from being counted twice.
  const buckets: RasterEdge[][] = [];
  for (let row = 0; row < QUALITY_RASTER_SIZE; row += 1) {
    buckets.push([]);
  }
  for (const edge of edges) {
    const firstRow = Math.max(0, Math.ceil(edge.y0 * QUALITY_OVERSAMPLE - 0.5));
    const lastRow = Math.min(
      QUALITY_RASTER_SIZE - 1,
      Math.ceil(edge.y1 * QUALITY_OVERSAMPLE - 0.5) - 1,
    );
    for (let row = firstRow; row <= lastRow; row += 1) {
      buckets[row]?.push(edge);
    }
  }

  const crossings: number[] = [];
  const directions: number[] = [];
  let covered = 0;

  for (let row = 0; row < QUALITY_RASTER_SIZE; row += 1) {
    const bucket = buckets[row];
    if (bucket === undefined || bucket.length === 0) {
      continue;
    }

    const y = (row + 0.5) / QUALITY_OVERSAMPLE;
    crossings.length = 0;
    directions.length = 0;

    for (const edge of bucket) {
      const x = edge.x0 + ((y - edge.y0) * (edge.x1 - edge.x0)) / (edge.y1 - edge.y0);
      // Insertion sort: a scanline crosses a handful of edges, not hundreds.
      let position = crossings.length;
      while (position > 0 && (crossings[position - 1] ?? 0) > x) {
        crossings[position] = crossings[position - 1] ?? 0;
        directions[position] = directions[position - 1] ?? 0;
        position -= 1;
      }
      crossings[position] = x;
      directions[position] = edge.direction;
    }

    let winding = 0;
    for (let index = 0; index + 1 < crossings.length; index += 1) {
      winding += directions[index] ?? 0;
      if (winding === 0) {
        continue;
      }
      const left = crossings[index] ?? 0;
      const right = crossings[index + 1] ?? 0;
      // Subpixel centres inside `[left, right)`.
      const firstColumn = Math.max(0, Math.ceil(left * QUALITY_OVERSAMPLE - 0.5));
      const lastColumn = Math.min(
        QUALITY_RASTER_SIZE,
        Math.ceil(right * QUALITY_OVERSAMPLE - 0.5),
      );
      if (lastColumn > firstColumn) {
        covered += lastColumn - firstColumn;
      }
    }
  }

  return covered * QUALITY_SUBPIXEL_AREA;
}

// ── inkRatio ────────────────────────────────────────────────────────────────

/**
 * The metric from pre-measured areas: `mid / ((1 - t) * from + t * to)`.
 *
 * When both ends are empty there is no ink to compare against, so the frame is
 * neutral (`1`) rather than `NaN` — the report must stay JSON-serialisable.
 */
export function inkRatioFromAreas(
  fromArea: number,
  midArea: number,
  toArea: number,
  t: number,
): number {
  const interpolated = (1 - t) * fromArea + t * toArea;
  if (!(interpolated > 0)) {
    return 1;
  }
  return midArea / interpolated;
}

/**
 * `inkRatio` for one frame: the frame's true covered area divided by the linear
 * interpolation of both end frames' true covered areas.
 *
 * A frame that keeps the ink constant reads `1`; a middle frame that bulges
 * reads above 1, one that pinches reads below 1. Signed-area sums are
 * deliberately not used: they count same-direction overlaps twice.
 */
export function inkRatio(from: Shape, mid: Shape, to: Shape, t: number): number {
  return inkRatioFromAreas(coveredArea(from), coveredArea(mid), coveredArea(to), t);
}

// ── Self-intersections ──────────────────────────────────────────────────────

/** Slop for "on the segment" comparisons; the same value the validator uses. */
const EPSILON: number = 1e-9;

function orientation(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  pxv: number,
  pyv: number,
): boolean {
  return (
    Math.min(ax, bx) - EPSILON <= pxv &&
    pxv <= Math.max(ax, bx) + EPSILON &&
    Math.min(ay, by) - EPSILON <= pyv &&
    pyv <= Math.max(ay, by) + EPSILON
  );
}

/** `true` when the two closed segments share at least one point. */
function segmentsTouch(
  a0x: number,
  a0y: number,
  a1x: number,
  a1y: number,
  b0x: number,
  b0y: number,
  b1x: number,
  b1y: number,
): boolean {
  const d1 = orientation(a0x, a0y, a1x, a1y, b0x, b0y);
  const d2 = orientation(a0x, a0y, a1x, a1y, b1x, b1y);
  const d3 = orientation(b0x, b0y, b1x, b1y, a0x, a0y);
  const d4 = orientation(b0x, b0y, b1x, b1y, a1x, a1y);

  if (
    ((d1 > EPSILON && d2 < -EPSILON) || (d1 < -EPSILON && d2 > EPSILON)) &&
    ((d3 > EPSILON && d4 < -EPSILON) || (d3 < -EPSILON && d4 > EPSILON))
  ) {
    return true;
  }
  if (Math.abs(d1) <= EPSILON && onSegment(a0x, a0y, a1x, a1y, b0x, b0y)) {
    return true;
  }
  if (Math.abs(d2) <= EPSILON && onSegment(a0x, a0y, a1x, a1y, b1x, b1y)) {
    return true;
  }
  if (Math.abs(d3) <= EPSILON && onSegment(b0x, b0y, b1x, b1y, a0x, a0y)) {
    return true;
  }
  if (Math.abs(d4) <= EPSILON && onSegment(b0x, b0y, b1x, b1y, a1x, a1y)) {
    return true;
  }
  return false;
}

/**
 * Crossings inside one contour, as a 64-point ring (validator rule 7's
 * sampling). Adjacent edges share a vertex by construction and are skipped;
 * zero-length edges are skipped as degenerate.
 */
function selfIntersectionsOfContour(contour: Contour): number {
  const sampled = resampleContour(contour, { samples: QUALITY_INTERSECTION_SAMPLES });
  if (sampled.degenerate) {
    return 0;
  }

  const points = sampled.points;
  const count = QUALITY_INTERSECTION_SAMPLES;
  const x = (index: number): number => points[index * 2] ?? 0;
  const y = (index: number): number => points[index * 2 + 1] ?? 0;
  let intersections = 0;

  for (let a = 0; a < count; a += 1) {
    const a2 = (a + 1) % count;
    if (x(a) === x(a2) && y(a) === y(a2)) {
      continue;
    }
    for (let b = a + 1; b < count; b += 1) {
      const b2 = (b + 1) % count;
      // Edges sharing a vertex: (a, a2) with the next edge (a2, …), or the
      // wrap-around pair (0, 1) / (n-1, 0).
      if (b === a2 || b2 === a) {
        continue;
      }
      if (x(b) === x(b2) && y(b) === y(b2)) {
        continue;
      }
      if (segmentsTouch(x(a), y(a), x(a2), y(a2), x(b), y(b), x(b2), y(b2))) {
        intersections += 1;
      }
    }
  }

  return intersections;
}

/**
 * Total self-intersections of a frame: how many times a single contour's
 * boundary crosses itself. Each crossing pair is counted once; touching at a
 * vertex of two non-adjacent edges counts as one.
 */
export function selfIntersections(shape: Shape): number {
  let total = 0;
  for (const contour of shape.contours) {
    total += selfIntersectionsOfContour(contour);
  }
  return total;
}

// ── Winding flips ───────────────────────────────────────────────────────────

function signOf(value: number): number {
  if (value > 0) {
    return 1;
  }
  if (value < 0) {
    return -1;
  }
  return 0;
}

/**
 * Contours whose mid-frame signed area has a sign that disagrees with **both**
 * ends, per contour index.
 *
 * Both end signs must be non-zero: a contour that collapses to a point at one
 * end has no winding to disagree with, and a contour whose two ends already
 * have opposite signs cannot "flip away from both". A zero mid-frame area is a
 * degenerate frame, not a flip.
 *
 * Contour indices are the output plan's order, which the planner keeps stable
 * across `t` (the morph invariant test asserts it).
 */
export function windingFlips(from: Shape, mid: Shape, to: Shape): number {
  const count = Math.min(from.contours.length, mid.contours.length, to.contours.length);
  let flips = 0;
  for (let index = 0; index < count; index += 1) {
    const fromContour = from.contours[index];
    const midContour = mid.contours[index];
    const toContour = to.contours[index];
    if (fromContour === undefined || midContour === undefined || toContour === undefined) {
      continue;
    }
    const fromSign = signOf(signedArea(fromContour));
    const toSign = signOf(signedArea(toContour));
    const midSign = signOf(signedArea(midContour));
    if (
      fromSign !== 0 &&
      toSign !== 0 &&
      midSign !== 0 &&
      midSign !== fromSign &&
      midSign !== toSign
    ) {
      flips += 1;
    }
  }
  return flips;
}

// ── Point travel ────────────────────────────────────────────────────────────

/**
 * The sample points of a frame, one ring per contour.
 *
 * These are the points the interpolator moves: the `M` point plus the endpoint
 * of every `L` / `C` segment. For bezier output the control points are derived
 * from these anchors, so the anchors are the right thing to measure.
 */
export function anchorPoints(shape: Shape): ContourAnchors {
  return shape.contours.map((contour) => {
    const anchors: Point[] = [];
    for (const segment of contour.segments) {
      if (segment.type === "M" || segment.type === "L" || segment.type === "C") {
        anchors.push(segment.to);
      }
    }
    return anchors;
  });
}

/**
 * Largest displacement of any sample point from its t = 0 position, divided by
 * the 24-unit canvas.
 *
 * "Same sample point" means the same contour index and vertex index: the
 * planner emits a fixed point count per contour for the whole plan, so index
 * `k` of contour `c` at frame `t` is the continuation of index `k` at `t = 0`.
 * (When a defensive length mismatch happens the shorter prefix is compared.)
 */
export function maxPointTravel(base: ContourAnchors, frame: ContourAnchors): number {
  const contourCount = Math.min(base.length, frame.length);
  let largest = 0;

  for (let contour = 0; contour < contourCount; contour += 1) {
    const baseAnchors = base[contour];
    const frameAnchors = frame[contour];
    if (baseAnchors === undefined || frameAnchors === undefined) {
      continue;
    }
    const pointCount = Math.min(baseAnchors.length, frameAnchors.length);
    for (let index = 0; index < pointCount; index += 1) {
      const before = baseAnchors[index];
      const after = frameAnchors[index];
      if (before === undefined || after === undefined) {
        continue;
      }
      const distance = Math.hypot(after[0] - before[0], after[1] - before[1]);
      if (distance > largest) {
        largest = distance;
      }
    }
  }

  return largest / QUALITY_CANVAS_SIZE;
}

// ── Angular monotonicity (ADR-016 B1, formalised by A5) ────────────────────

function meanPoint(points: readonly Point[]): Point {
  if (points.length === 0) {
    return [0, 0];
  }
  let sumX = 0;
  let sumY = 0;
  for (const point of points) {
    sumX += point[0];
    sumY += point[1];
  }
  return [sumX / points.length, sumY / points.length];
}

function spreadOf(points: readonly Point[], centre: Point): number {
  let sum = 0;
  for (const point of points) {
    const dx = point[0] - centre[0];
    const dy = point[1] - centre[1];
    sum += dx * dx + dy * dy;
  }
  return sum;
}

/** Rotation-only 2D Procrustes fit: angle in radians and RMS residual. */
function rigidFit(
  base: readonly Point[],
  frame: readonly Point[],
): { readonly theta: number; readonly residual: number } | null {
  const count = Math.min(base.length, frame.length);
  if (count < 3) {
    return null;
  }
  const baseCentre = meanPoint(base.slice(0, count));
  const frameCentre = meanPoint(frame.slice(0, count));
  if (spreadOf(base.slice(0, count), baseCentre) <= 1e-12 || spreadOf(frame.slice(0, count), frameCentre) <= 1e-12) {
    return null;
  }
  let cross = 0;
  let dot = 0;
  for (let index = 0; index < count; index += 1) {
    const a = base[index];
    const b = frame[index];
    if (a === undefined || b === undefined) {
      continue;
    }
    const ax = a[0] - baseCentre[0];
    const ay = a[1] - baseCentre[1];
    const bx = b[0] - frameCentre[0];
    const by = b[1] - frameCentre[1];
    cross += ax * by - ay * bx;
    dot += ax * bx + ay * by;
  }
  const theta = Math.atan2(cross, dot);
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  let sum = 0;
  for (let index = 0; index < count; index += 1) {
    const a = base[index];
    const b = frame[index];
    if (a === undefined || b === undefined) {
      continue;
    }
    const ax = a[0] - baseCentre[0];
    const ay = a[1] - baseCentre[1];
    const dx = ax * cos - ay * sin - (b[0] - frameCentre[0]);
    const dy = ax * sin + ay * cos - (b[1] - frameCentre[1]);
    sum += dx * dx + dy * dy;
  }
  return { theta, residual: Math.sqrt(sum / count) };
}

/** Angle in degrees of `frame` relative to `base` in the plan's point order. */
function directAngleDegrees(base: readonly Point[], frame: readonly Point[]): number {
  const fit = rigidFit(base, frame);
  return fit === null ? 0 : (fit.theta * 180) / Math.PI;
}

/**
 * The rotation-optimal fit between two endpoint rings.
 *
 * The engine aligns a pair by trying cyclic offsets and both windings; the
 * metric has to do the same, otherwise it would compare the frame against the
 * *translation*-optimal alignment and read zero error for a sliding morph
 * (ADR-016 §3: the two alignments differ by 6–7 degrees on plus → close).
 */
function rotationOptimalAngleDegrees(base: readonly Point[], target: readonly Point[]): number {
  if (base.length < 3 || target.length < 3 || base.length !== target.length) {
    return directAngleDegrees(base, target);
  }
  let best: { theta: number; residual: number } | null = null;
  for (const reversed of [false, true]) {
    const order = reversed ? [...target].reverse() : target;
    for (let offset = 0; offset < order.length; offset += 1) {
      const rotated = order.map((_, index) => order[(index + offset) % order.length] as Point);
      const fit = rigidFit(base, rotated);
      if (fit === null) {
        continue;
      }
      if (
        best === null ||
        fit.residual < best.residual - 1e-12 ||
        (Math.abs(fit.residual - best.residual) <= 1e-12 && Math.abs(fit.theta) < Math.abs(best.theta))
      ) {
        best = fit;
      }
    }
  }
  return best === null ? directAngleDegrees(base, target) : (best.theta * 180) / Math.PI;
}

/** Unwraps `next` to the representative within half a turn of `previous`. */
function unwrapDegrees(previous: number, next: number): number {
  let value = next;
  while (value - previous > 180) {
    value -= 360;
  }
  while (value - previous < -180) {
    value += 360;
  }
  return value;
}

/** Largest allowed step backwards when deciding "monotone" (degrees). */
const MONOTONE_EPSILON_DEGREES: number = 1e-9;

/**
 * Measures one paired contour's angle track.
 *
 * `frames[0]` is the base ring, `frames[last]` the target; `times` must have
 * one entry per frame. The expected turn is the rotation-optimal fit between
 * the two endpoints (see `rotationOptimalAngleDegrees`); the measured turn is
 * the direct angle at the last frame. The verdict requires both a monotone
 * track and `|measured - expected| <= ANGULAR_TOLERANCE_DEGREES`.
 */
export function angularMonotonicity(
  base: readonly Point[],
  frames: readonly (readonly Point[])[],
  times: readonly number[],
): AngularQuality {
  const target = frames[frames.length - 1] ?? base;
  const expected = rotationOptimalAngleDegrees(base, target);
  const samples: AngleSample[] = [];
  let previous = 0;
  frames.forEach((ring, index) => {
    const raw = directAngleDegrees(base, ring);
    const unwrapped = index === 0 ? raw : unwrapDegrees(previous, raw);
    samples.push({ t: times[index] ?? 0, degrees: unwrapped });
    previous = unwrapped;
  });

  let monotone = true;
  let sign = 0;
  for (let step = 1; step < samples.length; step += 1) {
    const delta = (samples[step]?.degrees ?? 0) - (samples[step - 1]?.degrees ?? 0);
    if (Math.abs(delta) <= MONOTONE_EPSILON_DEGREES) {
      continue;
    }
    const stepSign = delta > 0 ? 1 : -1;
    if (sign === 0) {
      sign = stepSign;
    } else if (stepSign !== sign) {
      monotone = false;
    }
  }

  const measured = samples[samples.length - 1]?.degrees ?? 0;
  const error = Math.abs(measured - expected);
  return {
    link: 0,
    expectedDegrees: expected,
    measuredDegrees: measured,
    errorDegrees: error,
    monotone: monotone && error <= ANGULAR_TOLERANCE_DEGREES,
    samples,
  };
}

/**
 * Measures every paired link of a rotation-declaring pair.
 *
 * Collapse / appear links are skipped: a point ring has no axis (ADR-016 §6).
 * The frames come from the real planner at the runtime tier, at
 * `t = 0, 0.125, …, 1` — nine samples, the same grid the reference metric uses.
 */
function angularQualityOf(
  pair: QualityPair,
  fromData: string,
  toData: string,
): AngularQuality[] {
  if (pair.rotation !== "auto") {
    return [];
  }
  const times: readonly number[] = [0, ...QUALITY_T_VALUES, 1];
  const plan = createMorphPlan(fromData, toData, {
    samples: 64,
    sampling: "fixed",
    output: "polyline",
    correspondence: pair.contourMap,
    rotation: "auto",
  });
  const frames = times.map((t) => anchorPoints(parsePathData(plan.sample(t))));
  const base = frames[0];
  const target = frames[frames.length - 1];
  if (base === undefined || target === undefined) {
    return [];
  }

  const results: AngularQuality[] = [];
  pair.contourMap.forEach((link, index) => {
    if (link.from === null || link.to === null) {
      return;
    }
    const baseRing = base[index];
    const targetRing = target[index];
    if (baseRing === undefined || targetRing === undefined || baseRing.length < 3) {
      return;
    }
    const rings = frames.map((frame) => frame[index] ?? baseRing);
    const measured = angularMonotonicity(baseRing, rings, times);
    results.push({ ...measured, link: index });
  });
  return results;
}

// ── Aggregate ───────────────────────────────────────────────────────────────

/** Measures one planned pair: endpoint areas once, then every frame. */
function qualityOfPlan(
  sampling: MorphSampling,
  output: MorphOutput,
  plan: MorphPlan,
): ModeQuality {
  const fromFrame = parsePathData(plan.sample(0));
  const toFrame = parsePathData(plan.sample(1));
  const fromAnchors = anchorPoints(fromFrame);
  const fromArea = coveredArea(fromFrame);
  const toArea = coveredArea(toFrame);

  const frames: FrameQuality[] = QUALITY_T_VALUES.map((t) => {
    const midFrame = parsePathData(plan.sample(t));
    return {
      t,
      inkRatio: inkRatioFromAreas(fromArea, coveredArea(midFrame), toArea, t),
      selfIntersections: selfIntersections(midFrame),
      windingFlips: windingFlips(fromFrame, midFrame, toFrame),
      maxPointTravel: maxPointTravel(fromAnchors, anchorPoints(midFrame)),
    };
  });

  return { sampling, output, frames };
}

/**
 * Measures one morph pair in all four modes and all seven in-between frames.
 *
 * `from` / `to` are icon definitions (or any composed shape); `pair` is the
 * manifest entry, and its `contourMap` is passed to `createMorphPlan` as
 * `correspondence` (ADR-015) so the measured frames are the explicit ones, not
 * the automatic matcher's guess. Mode order and `t` order are fixed by
 * `QUALITY_MODES` / `QUALITY_T_VALUES`, so the returned structure is
 * deterministic and directly JSON-serialisable.
 */
export function morphQuality(
  pair: QualityPair,
  from: ComposedShape,
  to: ComposedShape,
  options?: QualityOptions,
): PairQuality {
  const fromData = pathDataOf(from);
  const toData = pathDataOf(to);
  const samples = options?.samples;

  const modes: ModeQuality[] = QUALITY_MODES.map((mode) => {
    const resolved: MorphOptions =
      samples === undefined
        ? { ...mode, correspondence: pair.contourMap, ...(pair.rotation === undefined ? {} : { rotation: pair.rotation }) }
        : { ...mode, samples, correspondence: pair.contourMap, ...(pair.rotation === undefined ? {} : { rotation: pair.rotation }) };
    const plan = createMorphPlan(fromData, toData, resolved);
    return qualityOfPlan(resolved.sampling ?? "fixed", resolved.output ?? "polyline", plan);
  });

  return { from: pair.from, to: pair.to, modes, angular: angularQualityOf(pair, fromData, toData) };
}
