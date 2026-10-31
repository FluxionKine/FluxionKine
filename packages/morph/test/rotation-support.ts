/// <reference types="node" />
/**
 * Test-only apparatus for ADR-016's rotation prototype (B0) and the
 * `angularMonotonicity` reference metric (B1).
 *
 * Nothing here is exported from `@fluxionkine/morph` or reachable from `src/`.
 * It exists to answer two questions with measurements instead of intuition:
 *
 * 1. **B0** - which rigid decomposition should the engine implement? Two
 *    candidates are modelled side by side, both against the same prepared
 *    contour pairs:
 *    - `"per-contour"`: each matched pair gets its own closed-form 2D Procrustes
 *      angle theta about its own centroid; a frame is `lerp(centroid) +
 *      R(theta*t)` of the linearly interpolated residual.
 *    - `"shape"`: one theta and one centroid pair pooled over every matched
 *      contour, so the whole symbol turns as one rigid body.
 * 2. **B1** - `angularMonotonicity`, the metric `inkRatio` cannot express:
 *    "does this frame actually rotate?" A per-pair Procrustes angle is sampled
 *    along `t`, unwrapped, and required to move monotonically from 0 to the
 *    fitted theta within 5 degrees.
 *
 * Two pieces are deliberately mirrored from other packages:
 *
 * - **The nonzero-fill rasteriser and `inkRatio`** come from
 *   `packages/icons/src/quality.ts`. The engine may not import the icon set
 *   (`.dependency-cruiser.cjs`), so the definition is repeated here; the
 *   prototype checks it against a number published in the icon plan (the
 *   automatic chevron pair reads 1.53 at t = 0.5), which pins this copy to the
 *   gate's implementation.
 * - **Mirroring / rotating a shape** is how the tests build `chevron-up` and
 *   `chevron-left`. The plan says both are derived in the tests only; the icon
 *   set owns the real construction.
 *
 * The chevron sources are read from `packages/icons/svg` the way
 * `test/corpus-support.ts` reads the corpus: through `fs`, never through an
 * import, so the package boundary stays intact.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { parsePathData, signedAreaOfPoints } from "@fluxionkine/geometry";
import type { Contour, Point, Segment, Shape } from "@fluxionkine/geometry";

import { normalizeCorrespondence, resolveCorrespondence } from "../src/correspondence";
import type { CorrespondenceEntry } from "../src/correspondence";
import { prepareMorph } from "../src/planner";
import type { PreparedPair } from "../src/planner";
import { serializePolygon } from "../src/serialize";
import type { ContourLink } from "../src/types";

// ---------------------------------------------------------------------------
// Corpus
// ---------------------------------------------------------------------------

/** Points per contour every prototype measurement uses. */
export const PROTOTYPE_SAMPLES: number = 64;

/** Output precision: the runtime tier, i.e. what the icon gate measures. */
export const PROTOTYPE_PRECISION: number = 3;

/** Icon files live here, relative to the repo root. */
const ICON_DIRECTORY: string = "packages/icons/svg";

/** Every icon id on disk, sorted so the corpus order is stable. */
export function iconIds(): string[] {
  return readdirSync(join(process.cwd(), ICON_DIRECTORY))
    .filter((file) => file.endsWith(".svg"))
    .map((file) => file.slice(0, -4))
    .sort();
}

/** Path data of one generated icon: every `d` attribute, whitespace collapsed. */
export function iconPathData(id: string): string {
  const source = readFileSync(join(process.cwd(), ICON_DIRECTORY, `${id}.svg`), "utf8");
  const values: string[] = [];
  for (const match of source.matchAll(/\sd="([^"]*)"/g)) {
    values.push(match[1] ?? "");
  }
  return values.join(" ").replace(/\s+/g, " ").trim();
}

/** Parsed shape of one generated icon. */
export function iconShape(id: string): Shape {
  return parsePathData(iconPathData(id));
}

// ---------------------------------------------------------------------------
// Shape transforms (test-only construction of the rotated probes)
// ---------------------------------------------------------------------------

type PointMap = (point: Point) => Point;

function transformContour(contour: Contour, map: PointMap): Contour {
  const segments: Segment[] = contour.segments.map((segment): Segment => {
    if (segment.type === "C") {
      return { type: "C", c1: map(segment.c1), c2: map(segment.c2), to: map(segment.to) };
    }
    if (segment.type === "Z") {
      return { type: "Z" };
    }
    return { type: segment.type, to: map(segment.to) };
  });
  return { segments, closed: contour.closed, degenerate: contour.degenerate };
}

/** Applies a point map to every coordinate. Winding is not corrected. */
export function transformShape(shape: Shape, map: PointMap): Shape {
  return { contours: shape.contours.map((contour) => transformContour(contour, map)) };
}

/** Mirrors across the horizontal line `y = at` (SVG's y axis grows downwards). */
export function mirrorY(shape: Shape, at: number = 12): Shape {
  return transformShape(shape, ([x, y]) => [x, 2 * at - y]);
}

/** Mirrors across the vertical line `x = at`. */
export function mirrorX(shape: Shape, at: number = 12): Shape {
  return transformShape(shape, ([x, y]) => [2 * at - x, y]);
}

/** Rotates about `about` by `degrees` (positive = clockwise on screen). */
export function rotateShape(shape: Shape, degrees: number, about: Point = [12, 12]): Shape {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return transformShape(shape, ([x, y]) => {
    const dx = x - about[0];
    const dy = y - about[1];
    return [about[0] + dx * cos - dy * sin, about[1] + dx * sin + dy * cos];
  });
}

// ---------------------------------------------------------------------------
// Planning
// ---------------------------------------------------------------------------

/** Normalized + resolved entries for a correspondence table. */
export function entriesFor(
  links: readonly ContourLink[],
  from: Shape,
  to: Shape,
): readonly CorrespondenceEntry[] {
  return resolveCorrespondence(normalizeCorrespondence(links), from, to);
}

/** The planner's prepared pairs for one case, in table order. */
export function prototypePairs(
  from: Shape,
  to: Shape,
  links: readonly ContourLink[],
): readonly PreparedPair[] {
  return prepareMorph(from, to, {
    samples: PROTOTYPE_SAMPLES,
    sampling: "fixed",
    correspondence: entriesFor(links, from, to),
  }).pairs;
}

// ---------------------------------------------------------------------------
// Rigid fit (closed-form 2D Procrustes / Kabsch, rotation only)
// ---------------------------------------------------------------------------

/** One pair's rigid decomposition plus the numbers the report needs. */
export interface RigidFit {
  /** Canonical rotation angle in radians; positive = clockwise on screen. */
  readonly theta: number;
  readonly fromCentre: Point;
  readonly toCentre: Point;
  /**
   * `R(-theta) * (to - toCentre)`, interleaved.
   *
   * Interpolating `from - fromCentre` towards this array and rotating by
   * `theta*t` hits `from` at t = 0 and `to` at t = 1 exactly (in real
   * arithmetic).
   */
  readonly residual: Float64Array;
  /** RMS distance between `R(theta)*a` and `b` after centring, in user units. */
  readonly rigidError: number;
  /** `true` when one side has no spread (a collapse / appear point ring). */
  readonly degenerate: boolean;
}

/**
 * Angles this close to a half turn are canonicalised, so the direction is fixed.
 *
 * 0.01 rad is 0.57 degrees. The measured fit error of a genuine half turn is
 * 2.7e-6 rad (resampling noise on a rotated triangle), so the band absorbs the
 * noise with a wide margin while still being one degree short of a quarter
 * turn; a pair that is 179.5 degrees apart is a half turn for every purpose the
 * option has.
 */
const HALF_TURN_EPSILON: number = 1e-2;

/** Spread below which a point ring counts as a single point (squared units). */
const SPREAD_EPSILON: number = 1e-18;

function meanPoint(points: Float64Array): Point {
  const count = points.length / 2;
  if (count === 0) {
    return [0, 0];
  }
  let sumX = 0;
  let sumY = 0;
  for (let index = 0; index < count; index += 1) {
    sumX += points[index * 2] ?? 0;
    sumY += points[index * 2 + 1] ?? 0;
  }
  return [sumX / count, sumY / count];
}

function spreadOf(points: Float64Array, centre: Point): number {
  const count = points.length / 2;
  let sum = 0;
  for (let index = 0; index < count; index += 1) {
    const dx = (points[index * 2] ?? 0) - centre[0];
    const dy = (points[index * 2 + 1] ?? 0) - centre[1];
    sum += dx * dx + dy * dy;
  }
  return sum;
}

/**
 * Canonicalises a half turn.
 *
 * At theta = pi both directions are the same rotation and only the
 * *intermediate* frames differ (the symbol spins clockwise or
 * counter-clockwise). The raw `atan2` sign at that singularity is decided by
 * rounding noise, so the prototype - and the implementation - snap anything
 * within `HALF_TURN_EPSILON` of a half turn to `+pi`: clockwise on screen,
 * always.
 */
export function canonicalAngle(theta: number): number {
  return Math.abs(theta) >= Math.PI - HALF_TURN_EPSILON ? Math.PI : theta;
}

/** `R(-theta)` applied to `to - toCentre`, interleaved. */
function residualOf(to: Float64Array, toCentre: Point, theta: number): Float64Array {
  const count = to.length / 2;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const residual = new Float64Array(count * 2);
  for (let index = 0; index < count; index += 1) {
    const dx = (to[index * 2] ?? 0) - toCentre[0];
    const dy = (to[index * 2 + 1] ?? 0) - toCentre[1];
    // R(-theta) = [[cos, sin], [-sin, cos]].
    residual[index * 2] = dx * cos + dy * sin;
    residual[index * 2 + 1] = -dx * sin + dy * cos;
  }
  return residual;
}

function rigidErrorOf(
  from: Float64Array,
  to: Float64Array,
  theta: number,
  fromCentre: Point,
  toCentre: Point,
): number {
  const count = from.length / 2;
  if (count === 0) {
    return 0;
  }
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  let sum = 0;
  for (let index = 0; index < count; index += 1) {
    const ax = (from[index * 2] ?? 0) - fromCentre[0];
    const ay = (from[index * 2 + 1] ?? 0) - fromCentre[1];
    const bx = (to[index * 2] ?? 0) - toCentre[0];
    const by = (to[index * 2 + 1] ?? 0) - toCentre[1];
    const dx = ax * cos - ay * sin - bx;
    const dy = ax * sin + ay * cos - by;
    sum += dx * dx + dy * dy;
  }
  return Math.sqrt(sum / count);
}

/** Closed-form rotation-only fit of one pair, about its own centroids. */
export function fitRigid(from: Float64Array, to: Float64Array): RigidFit {
  const fromCentre = meanPoint(from);
  const toCentre = meanPoint(to);
  const spreadFrom = spreadOf(from, fromCentre);
  const spreadTo = spreadOf(to, toCentre);

  if (spreadFrom <= SPREAD_EPSILON || spreadTo <= SPREAD_EPSILON) {
    return {
      theta: 0,
      fromCentre,
      toCentre,
      residual: residualOf(to, toCentre, 0),
      rigidError: 0,
      degenerate: true,
    };
  }

  const count = from.length / 2;
  let cross = 0;
  let dot = 0;
  for (let index = 0; index < count; index += 1) {
    const ax = (from[index * 2] ?? 0) - fromCentre[0];
    const ay = (from[index * 2 + 1] ?? 0) - fromCentre[1];
    const bx = (to[index * 2] ?? 0) - toCentre[0];
    const by = (to[index * 2 + 1] ?? 0) - toCentre[1];
    cross += ax * by - ay * bx;
    dot += ax * bx + ay * by;
  }
  const theta = canonicalAngle(Math.atan2(cross, dot));
  return {
    theta,
    fromCentre,
    toCentre,
    residual: residualOf(to, toCentre, theta),
    rigidError: rigidErrorOf(from, to, theta, fromCentre, toCentre),
    degenerate: false,
  };
}

// ---------------------------------------------------------------------------
// Rotation-aware alignment
// ---------------------------------------------------------------------------

/** One rigid alignment of a `to` ring onto a `from` ring. */
export interface RigidAlignment {
  /** `to`'s points permuted/reversed so that index k corresponds to `from`'s k. */
  readonly points: Float64Array;
  readonly theta: number;
  readonly rms: number;
  readonly offset: number;
  readonly reversed: boolean;
  readonly fromCentre: Point;
  readonly toCentre: Point;
  /** `R(-theta) * (points - toCentre)`, interleaved. */
  readonly residual: Float64Array;
  /** `true` when one side is a point ring (a disappear / appear pair). */
  readonly degenerate: boolean;
}

/**
 * Tie tolerance: relative to the best residual, with an absolute floor (RMS).
 *
 * Both halves are calibrated on measurements, not on taste:
 *
 * - The absolute floor only has to absorb resampling noise, which showed up at
 *   6e-8 (a rotated capsule) and 3e-5 (a rotated rounded frame) RMS. 1e-6
 *   covers the first and deliberately does not cover the second, so an exactly
 *   symmetric contour keeps its 0-degree fit instead of taking a spurious half
 *   turn from a 3e-5 noise advantage.
 * - The relative part matters for inexact pairs (a capsule pair that differs
 *   in length fits at 0.30 RMS): the theta and theta+180 placements then differ
 *   by ~1e-10, which must count as a tie, or rounding decides the branch.
 */
const TIE_RELATIVE: number = 1e-3;

/** Absolute floor of the tie tolerance, in user units (RMS). */
const TIE_ABSOLUTE: number = 1e-6;

interface Candidate {
  readonly offset: number;
  readonly reversed: boolean;
  readonly theta: number;
  readonly rms: number;
}

/** `true` when `candidate` should replace `chosen` under the tie rule. */
function preferCandidate(candidate: Candidate, chosen: Candidate): boolean {
  const magnitude = Math.abs(candidate.theta);
  const chosenMagnitude = Math.abs(chosen.theta);
  if (magnitude < chosenMagnitude - 1e-15) {
    return true;
  }
  if (Math.abs(magnitude - chosenMagnitude) > 1e-15) {
    return false;
  }
  if (candidate.offset !== chosen.offset) {
    return candidate.offset < chosen.offset;
  }
  return !candidate.reversed && chosen.reversed;
}

/**
 * The best rigid alignment, and the angle that goes with it.
 *
 * The shipped `alignContours` picks the cyclic offset that minimises the
 * *translation* error, which biases a rotation fit badly: on `plus -> close` it
 * returns 38.4 degrees with a 1.71-unit RMS residual, while the
 * rotation-optimal correspondence gives 44.7 at 0.30. So the rotation path
 * searches the same admissible placements (winding fixed by the areas, every
 * cyclic offset) and keeps the one whose residual *after the rotation* is
 * smallest.
 *
 * Every placement it finds is a legal way to morph one ring into the other -
 * both endpoints still land exactly - so ties are resolved explicitly:
 *
 * - candidates within `max(1e-9, 1e-6 * best)` RMS count as equally good;
 * - among those, the smallest |theta| wins (the shortest motion). This keeps a
 *   pair of congruent, centrally symmetric contours (a capsule, a rounded
 *   frame) from spinning a half turn when a slide explains the data just as
 *   well;
 * - then the smaller offset, then the non-reversed placement, so the result is
 *   a total order.
 */
export function bestRigidAlignment(from: Float64Array, to: Float64Array): RigidAlignment {
  const count = from.length / 2;
  const fromCentre = meanPoint(from);
  const toCentre = meanPoint(to);
  const spreadFrom = spreadOf(from, fromCentre);
  const spreadTo = spreadOf(to, toCentre);

  if (count === 0 || spreadFrom <= SPREAD_EPSILON || spreadTo <= SPREAD_EPSILON) {
    return {
      points: Float64Array.from(to),
      theta: 0,
      rms: 0,
      offset: 0,
      reversed: false,
      fromCentre,
      toCentre,
      residual: residualOf(to, toCentre, 0),
      degenerate: true,
    };
  }

  const fromArea = signedAreaOfPoints(from);
  const toArea = signedAreaOfPoints(to);
  const windingKnown = fromArea !== 0 && toArea !== 0;
  const windingDiffers = windingKnown && Math.sign(fromArea) !== Math.sign(toArea);
  const directions: readonly boolean[] = windingKnown ? [windingDiffers] : [false, true];

  let spreadA = 0;
  for (let index = 0; index < count; index += 1) {
    const ax = (from[index * 2] ?? 0) - fromCentre[0];
    const ay = (from[index * 2 + 1] ?? 0) - fromCentre[1];
    spreadA += ax * ax + ay * ay;
  }

  const candidates: Candidate[] = [];
  for (const reversed of directions) {
    for (let offset = 0; offset < count; offset += 1) {
      let cross = 0;
      let dot = 0;
      let spreadB = 0;
      for (let k = 0; k < count; k += 1) {
        const shifted = (k + offset) % count;
        const j = reversed ? (count - shifted) % count : shifted;
        const ax = (from[k * 2] ?? 0) - fromCentre[0];
        const ay = (from[k * 2 + 1] ?? 0) - fromCentre[1];
        const bx = (to[j * 2] ?? 0) - toCentre[0];
        const by = (to[j * 2 + 1] ?? 0) - toCentre[1];
        cross += ax * by - ay * bx;
        dot += ax * bx + ay * by;
        spreadB += bx * bx + by * by;
      }
      const theta = canonicalAngle(Math.atan2(cross, dot));
      // Summed |R(theta)a - b|^2 = sum|a|^2 + sum|b|^2 - 2(cos*dot + sin*cross),
      // and at the optimal theta the bracket is hypot(dot, cross).
      const error2 = Math.max(0, spreadA + spreadB - 2 * Math.hypot(dot, cross));
      candidates.push({ offset, reversed, theta, rms: Math.sqrt(error2 / count) });
    }
  }

  let best = candidates[0] as Candidate;
  for (const candidate of candidates) {
    if (candidate.rms < best.rms) {
      best = candidate;
    }
  }
  const tolerance = Math.max(TIE_ABSOLUTE, TIE_RELATIVE * best.rms);
  let chosen = best;
  for (const candidate of candidates) {
    if (candidate.rms > best.rms + tolerance) {
      continue;
    }
    if (preferCandidate(candidate, chosen)) {
      chosen = candidate;
    }
  }

  const points = new Float64Array(count * 2);
  for (let k = 0; k < count; k += 1) {
    const shifted = (k + chosen.offset) % count;
    const j = chosen.reversed ? (count - shifted) % count : shifted;
    points[k * 2] = to[j * 2] ?? 0;
    points[k * 2 + 1] = to[j * 2 + 1] ?? 0;
  }

  return {
    points,
    theta: chosen.theta,
    rms: chosen.rms,
    offset: chosen.offset,
    reversed: chosen.reversed,
    fromCentre,
    toCentre,
    residual: residualOf(points, toCentre, chosen.theta),
    degenerate: false,
  };
}

// ---------------------------------------------------------------------------
// Rotation models
// ---------------------------------------------------------------------------

/** The two B0 candidates. */
export type RotationKind = "per-contour" | "shape";

/** One pair's transform inside a model. */
export interface PairRotation {
  readonly theta: number;
  readonly fromCentre: Point;
  readonly toCentre: Point;
  readonly residual: Float64Array;
  /** `true` for a disappear / appear pair: no rotation is applied. */
  readonly degenerate: boolean;
}

export interface RotationModel {
  readonly kind: RotationKind;
  readonly rotations: readonly PairRotation[];
  /** Pooled angle for `"shape"`; `NaN` for `"per-contour"`. */
  readonly shapeTheta: number;
  /** Per-pair RMS rigid error, in user units (0 for collapse pairs). */
  readonly rigidErrors: readonly number[];
  /** The chosen alignment's offset, for the report only. */
  readonly offsets: readonly number[];
}

function pooledFit(pairs: readonly PreparedPair[]): {
  theta: number;
  fromCentre: Point;
  toCentre: Point;
} {
  let fromCount = 0;
  let toCount = 0;
  let fromSumX = 0;
  let fromSumY = 0;
  let toSumX = 0;
  let toSumY = 0;
  const real: PreparedPair[] = [];

  for (const pair of pairs) {
    if (spreadOf(pair.from, meanPoint(pair.from)) <= SPREAD_EPSILON) {
      continue;
    }
    if (spreadOf(pair.to, meanPoint(pair.to)) <= SPREAD_EPSILON) {
      continue;
    }
    real.push(pair);
    const fromCount2 = pair.from.length / 2;
    for (let index = 0; index < fromCount2; index += 1) {
      fromSumX += pair.from[index * 2] ?? 0;
      fromSumY += pair.from[index * 2 + 1] ?? 0;
    }
    fromCount += fromCount2;
    const toCount2 = pair.to.length / 2;
    for (let index = 0; index < toCount2; index += 1) {
      toSumX += pair.to[index * 2] ?? 0;
      toSumY += pair.to[index * 2 + 1] ?? 0;
    }
    toCount += toCount2;
  }

  if (fromCount === 0 || toCount === 0) {
    return { theta: 0, fromCentre: [12, 12], toCentre: [12, 12] };
  }

  const fromCentre: Point = [fromSumX / fromCount, fromSumY / fromCount];
  const toCentre: Point = [toSumX / toCount, toSumY / toCount];

  let cross = 0;
  let dot = 0;
  for (const pair of real) {
    const count = pair.from.length / 2;
    for (let index = 0; index < count; index += 1) {
      const ax = (pair.from[index * 2] ?? 0) - fromCentre[0];
      const ay = (pair.from[index * 2 + 1] ?? 0) - fromCentre[1];
      const bx = (pair.to[index * 2] ?? 0) - toCentre[0];
      const by = (pair.to[index * 2 + 1] ?? 0) - toCentre[1];
      cross += ax * by - ay * bx;
      dot += ax * bx + ay * by;
    }
  }

  return { theta: canonicalAngle(Math.atan2(cross, dot)), fromCentre, toCentre };
}

/** Builds one of the two candidate models over the same planner output. */
export function buildRotationModel(
  kind: RotationKind,
  pairs: readonly PreparedPair[],
): RotationModel {
  if (kind === "per-contour") {
    const alignments = pairs.map((pair) => bestRigidAlignment(pair.from, pair.to));
    return {
      kind,
      rotations: alignments.map((alignment) => ({
        theta: alignment.theta,
        fromCentre: alignment.fromCentre,
        toCentre: alignment.toCentre,
        residual: alignment.residual,
        degenerate: alignment.degenerate,
      })),
      shapeTheta: Number.NaN,
      rigidErrors: alignments.map((alignment) => alignment.rms),
      offsets: alignments.map((alignment) => alignment.offset),
    };
  }

  const pooled = pooledFit(pairs);
  const rotations: PairRotation[] = pairs.map((pair) => {
    const degenerate =
      spreadOf(pair.from, meanPoint(pair.from)) <= SPREAD_EPSILON ||
      spreadOf(pair.to, meanPoint(pair.to)) <= SPREAD_EPSILON;
    const theta = degenerate ? 0 : pooled.theta;
    return {
      theta,
      fromCentre: pooled.fromCentre,
      toCentre: pooled.toCentre,
      residual: residualOf(pair.to, pooled.toCentre, theta),
      degenerate,
    };
  });
  const rigidErrors = pairs.map((pair, index) => {
    const rotation = rotations[index];
    if (rotation === undefined || rotation.degenerate) {
      return 0;
    }
    return rigidErrorOf(pair.from, pair.to, rotation.theta, pooled.fromCentre, pooled.toCentre);
  });

  return {
    kind,
    rotations,
    shapeTheta: pooled.theta,
    rigidErrors,
    offsets: rotations.map(() => 0),
  };
}

// ---------------------------------------------------------------------------
// Frames
// ---------------------------------------------------------------------------

/** The interpolator the engine ships today: point-wise linear, no rotation. */
export function linearRings(pairs: readonly PreparedPair[], t: number): Float64Array[] {
  const complement = 1 - t;
  return pairs.map((pair) => {
    const count = pair.from.length / 2;
    const points = new Float64Array(count * 2);
    for (let index = 0; index < count; index += 1) {
      points[index * 2] =
        (pair.from[index * 2] ?? 0) * complement + (pair.to[index * 2] ?? 0) * t;
      points[index * 2 + 1] =
        (pair.from[index * 2 + 1] ?? 0) * complement + (pair.to[index * 2 + 1] ?? 0) * t;
    }
    return points;
  });
}

/**
 * One rigid frame: `lerp(centre) + R(theta*t) * lerp(from - fromCentre, residual)`.
 *
 * At t = 0 this is `from` and at t = 1 it is `to` (up to one ulp), which is
 * what makes the option invisible at both ends.
 */
export function rotatedRings(
  pairs: readonly PreparedPair[],
  model: RotationModel,
  t: number,
): Float64Array[] {
  const complement = 1 - t;
  return pairs.map((pair, pairIndex) => {
    const rotation = model.rotations[pairIndex];
    if (rotation === undefined) {
      return new Float64Array(0);
    }
    const count = pair.from.length / 2;
    const angle = rotation.theta * t;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const pivotX = rotation.fromCentre[0] + (rotation.toCentre[0] - rotation.fromCentre[0]) * t;
    const pivotY = rotation.fromCentre[1] + (rotation.toCentre[1] - rotation.fromCentre[1]) * t;

    const points = new Float64Array(count * 2);
    for (let index = 0; index < count; index += 1) {
      const ux = (pair.from[index * 2] ?? 0) - rotation.fromCentre[0];
      const uy = (pair.from[index * 2 + 1] ?? 0) - rotation.fromCentre[1];
      const vx = rotation.residual[index * 2] ?? 0;
      const vy = rotation.residual[index * 2 + 1] ?? 0;
      const rx = ux * complement + vx * t;
      const ry = uy * complement + vy * t;
      points[index * 2] = pivotX + rx * cos - ry * sin;
      points[index * 2 + 1] = pivotY + rx * sin + ry * cos;
    }
    return points;
  });
}

/** One frame as path data, in the engine's polyline format. */
export function framePath(
  rings: readonly Float64Array[],
  precision: number = PROTOTYPE_PRECISION,
): string {
  const contours: string[] = [];
  for (const ring of rings) {
    const d = serializePolygon(ring, precision);
    if (d.length > 0) {
      contours.push(d);
    }
  }
  return contours.join(" ");
}

// ---------------------------------------------------------------------------
// inkRatio (mirror of packages/icons/src/quality.ts)
// ---------------------------------------------------------------------------

/** The icon canvas, in user units. */
export const CANVAS_SIZE: number = 24;

/** Subpixel samples per user unit per axis. */
export const OVERSAMPLE: number = 8;

/** Raster grid size per axis. */
export const RASTER_SIZE: number = CANVAS_SIZE * OVERSAMPLE;

/** One subpixel's area in square user units. */
export const SUBPIXEL_AREA: number = 1 / (OVERSAMPLE * OVERSAMPLE);

/** Chords per cubic when flattening, matching the gate. */
export const CUBIC_STEPS: number = 16;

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

function flattenContour(contour: Contour): Point[] {
  const points: Point[] = [];
  let current: Point = [0, 0];
  let started = false;
  for (const segment of contour.segments) {
    switch (segment.type) {
      case "M":
      case "L":
        points.push(segment.to);
        current = segment.to;
        started = true;
        break;
      case "C":
        if (started) {
          for (let step = 1; step < CUBIC_STEPS; step += 1) {
            points.push(cubicPoint(current, segment.c1, segment.c2, segment.to, step / CUBIC_STEPS));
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

interface RasterEdge {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly direction: number;
}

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

/** True covered area of one frame under nonzero fill, 8x supersampled. */
export function coveredArea(shape: Shape): number {
  const edges = rasterEdges(shape);
  if (edges.length === 0) {
    return 0;
  }

  const buckets: RasterEdge[][] = [];
  for (let row = 0; row < RASTER_SIZE; row += 1) {
    buckets.push([]);
  }
  for (const edge of edges) {
    const firstRow = Math.max(0, Math.ceil(edge.y0 * OVERSAMPLE - 0.5));
    const lastRow = Math.min(RASTER_SIZE - 1, Math.ceil(edge.y1 * OVERSAMPLE - 0.5) - 1);
    for (let row = firstRow; row <= lastRow; row += 1) {
      buckets[row]?.push(edge);
    }
  }

  const crossings: number[] = [];
  const directions: number[] = [];
  let covered = 0;

  for (let row = 0; row < RASTER_SIZE; row += 1) {
    const bucket = buckets[row];
    if (bucket === undefined || bucket.length === 0) {
      continue;
    }
    const y = (row + 0.5) / OVERSAMPLE;
    crossings.length = 0;
    directions.length = 0;
    for (const edge of bucket) {
      const x = edge.x0 + ((y - edge.y0) * (edge.x1 - edge.x0)) / (edge.y1 - edge.y0);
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
      const firstColumn = Math.max(0, Math.ceil(left * OVERSAMPLE - 0.5));
      const lastColumn = Math.min(RASTER_SIZE, Math.ceil(right * OVERSAMPLE - 0.5));
      if (lastColumn > firstColumn) {
        covered += lastColumn - firstColumn;
      }
    }
  }

  return covered * SUBPIXEL_AREA;
}

/** `mid / ((1 - t) * from + t * to)`; `1` when both ends are empty. */
export function inkRatioOfAreas(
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

// ---------------------------------------------------------------------------
// Point travel
// ---------------------------------------------------------------------------

/** Largest displacement of any sample point from t = 0, over the canvas size. */
export function maxPointTravel(
  base: readonly Float64Array[],
  frame: readonly Float64Array[],
): number {
  const contourCount = Math.min(base.length, frame.length);
  let largest = 0;
  for (let contour = 0; contour < contourCount; contour += 1) {
    const before = base[contour];
    const after = frame[contour];
    if (before === undefined || after === undefined) {
      continue;
    }
    const count = Math.min(before.length, after.length) / 2;
    for (let index = 0; index < count; index += 1) {
      const distance = Math.hypot(
        (after[index * 2] ?? 0) - (before[index * 2] ?? 0),
        (after[index * 2 + 1] ?? 0) - (before[index * 2 + 1] ?? 0),
      );
      if (distance > largest) {
        largest = distance;
      }
    }
  }
  return largest / CANVAS_SIZE;
}

// ---------------------------------------------------------------------------
// B1: angularMonotonicity
// ---------------------------------------------------------------------------

/** One unwrapped angle sample, in degrees. */
export interface AngleSample {
  readonly t: number;
  readonly degrees: number;
}

/** The metric's verdict for one contour pair. */
export interface AngularMonotonicity {
  /** Index of the contour pair in the plan. */
  readonly pair: number;
  /** The rotation the pair is supposed to make, in degrees. */
  readonly expectedDegrees: number;
  /** Angle measured at t = 1, in degrees. */
  readonly measuredDegrees: number;
  /** `|measured - expected|`, in degrees. */
  readonly errorDegrees: number;
  /** `true` when every step has the same sign (zero steps allowed). */
  readonly monotone: boolean;
  readonly samples: readonly AngleSample[];
}

/** Tolerance the definition allows: total turn within 5 degrees of theta. */
export const ANGULAR_TOLERANCE_DEGREES: number = 5;

/** Largest allowed step backwards when deciding "monotone" (degrees). */
const MONOTONE_EPSILON: number = 1e-9;

function unwrap(previous: number, next: number): number {
  let value = next;
  while (value - previous > Math.PI) {
    value -= Math.PI * 2;
  }
  while (value - previous < -Math.PI) {
    value += Math.PI * 2;
  }
  return value;
}

/**
 * The B1 reference metric.
 *
 * For every listed contour pair, the Procrustes angle between its t = 0 ring
 * and the ring at each `t` is measured, unwrapped so consecutive samples stay
 * within a half turn, and then judged twice:
 *
 * - **monotone**: no step goes backwards (or, for a negative theta, forwards);
 *   a shape that flips and flips back fails here;
 * - **total**: the angle at t = 1 is within `ANGULAR_TOLERANCE_DEGREES` of the
 *   pair's fitted theta; a shape that wobbles but ends up right fails here.
 *
 * The expected angles come from the rigid decomposition, not from the engine,
 * so this measures the *frame*, not the option. Collapse / appear pairs are
 * excluded by the caller: a point ring has no axis to measure.
 */
export function angularMonotonicity(
  baseRings: readonly Float64Array[],
  frames: readonly (readonly Float64Array[])[],
  tValues: readonly number[],
  expectedDegrees: readonly number[],
  pairIndices: readonly number[] = baseRings.map((_, index) => index),
): readonly AngularMonotonicity[] {
  const results: AngularMonotonicity[] = [];

  for (const pair of pairIndices) {
    const base = baseRings[pair];
    if (base === undefined) {
      continue;
    }
    const samples: AngleSample[] = [];
    let previous = 0;

    tValues.forEach((t, index) => {
      const frame = frames[index];
      const ring = frame?.[pair];
      if (ring === undefined) {
        return;
      }
      const raw = fitRigid(base, ring).theta;
      const unwrapped = index === 0 ? raw : unwrap(previous, raw);
      samples.push({ t, degrees: (unwrapped * 180) / Math.PI });
      previous = unwrapped;
    });

    let monotone = true;
    let sign = 0;
    for (let index = 1; index < samples.length; index += 1) {
      const step = (samples[index]?.degrees ?? 0) - (samples[index - 1]?.degrees ?? 0);
      if (Math.abs(step) <= MONOTONE_EPSILON) {
        continue;
      }
      if (sign === 0) {
        sign = step > 0 ? 1 : -1;
      } else if ((step > 0 ? 1 : -1) !== sign) {
        monotone = false;
      }
    }

    const expected = expectedDegrees[pair] ?? 0;
    const measured = samples[samples.length - 1]?.degrees ?? 0;
    const error = Math.abs(measured - expected);
    results.push({
      pair,
      expectedDegrees: expected,
      measuredDegrees: measured,
      errorDegrees: error,
      monotone: monotone && error <= ANGULAR_TOLERANCE_DEGREES,
      samples,
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// Timing
// ---------------------------------------------------------------------------

/** Median milliseconds per call over `batches - 1` timed batches. */
export function medianCallMs(task: () => void, iterations: number, batches: number = 7): number {
  const timings: number[] = [];
  for (let batch = 0; batch < batches; batch += 1) {
    // Warm-up happens implicitly: the first batch is discarded.
    const start = performance.now();
    for (let index = 0; index < iterations; index += 1) {
      task();
    }
    timings.push((performance.now() - start) / iterations);
  }
  timings.shift();
  timings.sort((a, b) => a - b);
  return timings[Math.floor(timings.length / 2)] ?? 0;
}
