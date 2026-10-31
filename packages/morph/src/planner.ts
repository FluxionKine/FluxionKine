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
  centroid,
  collapseSurplus,
  collapseToPoint,
  matchContours,
  resampleContour,
} from "@fluxionkine/geometry";
import type { Contour, Shape } from "@fluxionkine/geometry";

import type { CorrespondenceEntry } from "./correspondence";
import { fitRotatedPair } from "./rotation";
import type { PairRotation } from "./rotation";
import type { MorphRotation, MorphSampling } from "./types";

/** One aligned contour pair; both arrays hold the same number of points. */
export interface PreparedPair {
  readonly from: Float64Array;
  readonly to: Float64Array;
  /**
   * The rigid motion of this pair (ADR-016), present only when
   * `rotation: "auto"` found a turn above the threshold. `from` and `to` are
   * then the rings the fit was computed on; `sample(t)` rotates `to`'s
   * residual instead of interpolating the two points directly.
   */
  readonly rotation?: PairRotation;
}

export interface PreparedMorph {
  readonly pairs: readonly PreparedPair[];
}

/** Everything the planner needs from the resolved options. */
export interface PrepareOptions {
  readonly samples: number;
  readonly sampling: MorphSampling;
  /** `"auto"` fits and applies a rigid rotation per matched pair (ADR-016). */
  readonly rotation?: MorphRotation;
  /**
   * Explicit correspondence entries (ADR-015), already validated against both
   * shapes. When present, automatic matching is skipped entirely.
   */
  readonly correspondence?: readonly CorrespondenceEntry[];
}

/**
 * Resamples one matched pair and aligns it.
 *
 * The two paths differ only here: with rotation on, the alignment is searched
 * for the smallest rigid residual and the fit comes back with it; otherwise
 * `alignContours` keeps the translation-optimal alignment, exactly as before.
 */
function preparePair(
  fromContour: Contour,
  toContour: Contour,
  count: number,
  rotate: boolean,
): PreparedPair {
  const fromSample = resampleContour(fromContour, { samples: count });
  const toSample = resampleContour(toContour, { samples: count });

  if (rotate) {
    const rotated = fitRotatedPair(fromSample.points, toSample.points);
    if (rotated !== undefined) {
      return { from: fromSample.points, to: rotated.points, rotation: rotated.rotation };
    }
  }

  // `from` is the anchor; `to` is rotated/reversed onto it.
  const aligned = alignContours(fromSample, toSample);
  return { from: fromSample.points, to: aligned.points };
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
 * Two planning strategies, chosen by the options:
 *
 * - **explicit** (ADR-015): one output contour per entry of the caller's
 *   correspondence table, in the table's order. Nothing is matched or
 *   classified; a disappearing or appearing contour collapses onto its own
 *   centroid through `collapseToPoint`.
 * - **automatic** (the default): `matchContours` pairs same-kind contours and
 *   the surplus fades towards the nearest matched target.
 *
 * Deterministic either way: contour order is the table order in explicit mode,
 * and matched pairs (ascending `from` index), then surplus `from` contours, then
 * surplus `to` contours (both ascending) in automatic mode.
 *
 * With `rotation: "auto"` (ADR-016) each *matched* pair is additionally fitted
 * against a rigid motion in `preparePair`; surplus contours and the explicit
 * vanish / appear entries stay linear, so a contour fading out never turns.
 */
export function prepareMorph(from: Shape, to: Shape, options: PrepareOptions): PreparedMorph {
  const { samples, sampling, correspondence } = options;
  const adaptive = sampling === "adaptive";
  const rotate = options.rotation === "auto";

  if (correspondence !== undefined) {
    return { pairs: prepareExplicit(from, to, correspondence, { samples, sampling, rotate }) };
  }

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
    pairs.push(preparePair(fromContour, toContour, count, rotate));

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

/**
 * Explicit-correspondence planning (ADR-015 §2, §3, §5).
 *
 * One prepared pair per table entry, in table order. Paired contours are
 * resampled to one shared count and aligned on `from`, exactly like the
 * automatic path. A disappearing contour fades into its own centroid and an
 * appearing one grows out of its own centroid, both as a degenerate point ring —
 * the same fallback primitive the automatic path uses for a count mismatch.
 *
 * No `matchContours`, no `classifyContours`: the table already says everything
 * the planner would otherwise have to guess.
 */
function prepareExplicit(
  from: Shape,
  to: Shape,
  entries: readonly CorrespondenceEntry[],
  options: { readonly samples: number; readonly sampling: MorphSampling; readonly rotate: boolean },
): PreparedPair[] {
  const { samples, sampling, rotate } = options;
  const adaptive = sampling === "adaptive";
  const countFor = (contour: Contour): number => (adaptive ? adaptiveSampleCount(contour) : samples);
  const pairs: PreparedPair[] = [];

  for (const entry of entries) {
    if (entry.kind === "pair") {
      const fromContour = from.contours[entry.from];
      const toContour = to.contours[entry.to];
      if (fromContour === undefined || toContour === undefined) {
        continue;
      }
      const count = adaptive
        ? Math.max(adaptiveSampleCount(fromContour), adaptiveSampleCount(toContour))
        : samples;
      pairs.push(preparePair(fromContour, toContour, count, rotate));
      continue;
    }

    if (entry.kind === "vanish") {
      const contour = from.contours[entry.from];
      if (contour === undefined) {
        continue;
      }
      const count = countFor(contour);
      pairs.push({
        from: resampleContour(contour, { samples: count }).points,
        to: collapseToPoint(centroid(contour), count).points,
      });
      continue;
    }

    const contour = to.contours[entry.to];
    if (contour === undefined) {
      continue;
    }
    const count = countFor(contour);
    pairs.push({
      from: collapseToPoint(centroid(contour), count).points,
      to: resampleContour(contour, { samples: count }).points,
    });
  }

  return pairs;
}

