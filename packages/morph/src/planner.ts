/**
 * Morph planning pipeline (M3-01).
 *
 * Everything expensive happens here, once: sample both shapes, match contours
 * (outer with outer, hole with hole), align each matched pair's start point and
 * winding, and give every surplus contour a collapsed partner (M2-10's
 * fallback). The result is two flat coordinate arrays per contour pair, which
 * `sample(t)` only interpolates.
 *
 * ## Sampling modes
 *
 * - `"fixed"` samples every contour at `samples` points.
 * - `"adaptive"` asks geometry's `adaptiveSampleCount` per contour
 *   (curvature-aware, v0.2) and uses `max(countFrom, countTo)` for each matched
 *   pair. One count per pair is the invariant the interpolator needs: the aligned
 *   arrays are indexed together, so a length mismatch would corrupt the morph.
 *
 * ADR-005 scope: closed filled contours including holes. Inputs are already
 * normalized shapes by the time they reach here — the caller parses path data.
 */

import {
  adaptiveSampleCount,
  alignContours,
  collapseSurplus,
  matchContours,
  resampleContour,
} from "@fluxionkine/geometry";
import type { Contour, Shape } from "@fluxionkine/geometry";

import type { MorphSampling } from "./types";

/** One aligned contour pair; both arrays hold the same number of points. */
export interface PreparedPair {
  readonly from: Float64Array;
  readonly to: Float64Array;
}

export interface PreparedMorph {
  readonly pairs: readonly PreparedPair[];
}

/** Everything the planner needs from the resolved options. */
export interface PrepareOptions {
  readonly samples: number;
  readonly sampling: MorphSampling;
}

/**
 * Target list for a collapsed contour: same-kind partners when there are any,
 * otherwise every matched partner.
 *
 * Grouping by kind matters for concentric shapes, where a hole's centroid and
 * its outer contour's centroid coincide — a surplus hole should fade towards a
 * matched hole, not towards the outer ring it sits inside.
 */
function pickTargets(all: readonly Contour[], sameKind: readonly Contour[]): Contour[] {
  return sameKind.length > 0 ? [...sameKind] : [...all];
}

/**
 * Builds the interpolation data for one morph.
 *
 * Deterministic: contour order is matched pairs (ascending `from` index), then
 * surplus `from` contours, then surplus `to` contours (both ascending).
 */
export function prepareMorph(from: Shape, to: Shape, options: PrepareOptions): PreparedMorph {
  const { samples, sampling } = options;
  const adaptive = sampling === "adaptive";

  // Classification samples are independent of the morph sample count: the
  // matcher only needs a coarse polygon to decide outer versus hole.
  const match = matchContours(from, to);

  const countFor = (contour: Contour): number =>
    adaptive ? adaptiveSampleCount(contour) : samples;

  const pairs: PreparedPair[] = [];
  const matchedFrom: Contour[] = [];
  const matchedTo: Contour[] = [];
  const matchedFromOuter: Contour[] = [];
  const matchedFromHole: Contour[] = [];
  const matchedToOuter: Contour[] = [];
  const matchedToHole: Contour[] = [];

  for (const pair of match.matches) {
    const fromContour = from.contours[pair.from];
    const toContour = to.contours[pair.to];
    if (fromContour === undefined || toContour === undefined) {
      continue;
    }

    // One count for the pair, so both aligned arrays are indexed together.
    const count = adaptive
      ? Math.max(adaptiveSampleCount(fromContour), adaptiveSampleCount(toContour))
      : samples;
    const fromSample = resampleContour(fromContour, { samples: count });
    const toSample = resampleContour(toContour, { samples: count });

    // `from` is the anchor; `to` is rotated/reversed onto it.
    const aligned = alignContours(fromSample, toSample);
    pairs.push({ from: fromSample.points, to: aligned.points });

    matchedFrom.push(fromContour);
    matchedTo.push(toContour);
    if (match.fromNesting[pair.from]?.isHole === true) {
      matchedFromHole.push(fromContour);
    } else {
      matchedFromOuter.push(fromContour);
    }
    if (match.toNesting[pair.to]?.isHole === true) {
      matchedToHole.push(toContour);
    } else {
      matchedToOuter.push(toContour);
    }
  }

  // Surplus `from` contours fade out towards the nearest matched target.
  for (const index of match.unmatchedFrom) {
    const contour = from.contours[index];
    if (contour === undefined) {
      continue;
    }
    const count = countFor(contour);
    const sample = resampleContour(contour, { samples: count });
    const sameKind = match.fromNesting[index]?.isHole === true ? matchedToHole : matchedToOuter;
    const collapsed = collapseSurplus([contour], pickTargets(matchedTo, sameKind), { samples: count })[0];
    if (collapsed === undefined) {
      continue;
    }
    pairs.push({ from: sample.points, to: collapsed.points });
  }

  // Surplus `to` contours fade in from the nearest matched source.
  for (const index of match.unmatchedTo) {
    const contour = to.contours[index];
    if (contour === undefined) {
      continue;
    }
    const count = countFor(contour);
    const sample = resampleContour(contour, { samples: count });
    const sameKind = match.toNesting[index]?.isHole === true ? matchedFromHole : matchedFromOuter;
    const collapsed = collapseSurplus([contour], pickTargets(matchedFrom, sameKind), { samples: count })[0];
    if (collapsed === undefined) {
      continue;
    }
    pairs.push({ from: collapsed.points, to: sample.points });
  }

  return { pairs };
}
