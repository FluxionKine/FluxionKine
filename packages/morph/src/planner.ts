/**
 * Morph planning pipeline (M3-01).
 *
 * Everything expensive happens here, once: sample both shapes at a fixed count,
 * match contours (outer with outer, hole with hole), align each matched pair's
 * start point and winding, and give every surplus contour a collapsed partner
 * (M2-10's fallback). The result is two flat coordinate arrays per contour pair,
 * which `sample(t)` only interpolates.
 *
 * ADR-005 scope: closed filled contours including holes. Inputs are already
 * normalized shapes by the time they reach here — the caller parses path data.
 */

import {
  alignContours,
  collapseSurplus,
  matchContours,
  resampleShape,
} from "@fluxionkine/geometry";
import type { Contour, Shape } from "@fluxionkine/geometry";

/** One aligned contour pair; both arrays hold the same number of points. */
export interface PreparedPair {
  readonly from: Float64Array;
  readonly to: Float64Array;
}

export interface PreparedMorph {
  readonly pairs: readonly PreparedPair[];
  readonly samples: number;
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
export function prepareMorph(from: Shape, to: Shape, samples: number): PreparedMorph {
  const fromSamples = resampleShape(from, { samples });
  const toSamples = resampleShape(to, { samples });

  // Classification samples are independent of the morph sample count: the
  // matcher only needs a coarse polygon to decide outer versus hole.
  const match = matchContours(from, to);

  const pairs: PreparedPair[] = [];
  const matchedFrom: Contour[] = [];
  const matchedTo: Contour[] = [];
  const matchedFromOuter: Contour[] = [];
  const matchedFromHole: Contour[] = [];
  const matchedToOuter: Contour[] = [];
  const matchedToHole: Contour[] = [];

  for (const pair of match.matches) {
    const fromSample = fromSamples[pair.from];
    const toSample = toSamples[pair.to];
    const fromContour = from.contours[pair.from];
    const toContour = to.contours[pair.to];
    if (fromSample === undefined || toSample === undefined) {
      continue;
    }
    if (fromContour === undefined || toContour === undefined) {
      continue;
    }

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
    const sample = fromSamples[index];
    if (contour === undefined || sample === undefined) {
      continue;
    }
    const sameKind = match.fromNesting[index]?.isHole === true ? matchedToHole : matchedToOuter;
    const collapsed = collapseSurplus([contour], pickTargets(matchedTo, sameKind), { samples })[0];
    if (collapsed === undefined) {
      continue;
    }
    pairs.push({ from: sample.points, to: collapsed.points });
  }

  // Surplus `to` contours fade in from the nearest matched source.
  for (const index of match.unmatchedTo) {
    const contour = to.contours[index];
    const sample = toSamples[index];
    if (contour === undefined || sample === undefined) {
      continue;
    }
    const sameKind = match.toNesting[index]?.isHole === true ? matchedFromHole : matchedFromOuter;
    const collapsed = collapseSurplus([contour], pickTargets(matchedFrom, sameKind), { samples })[0];
    if (collapsed === undefined) {
      continue;
    }
    pairs.push({ from: collapsed.points, to: sample.points });
  }

  return { pairs, samples };
}
