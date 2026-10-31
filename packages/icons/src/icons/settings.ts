/**
 * settings — an eight-tooth cog drawn as a stroke, with a toothed hole.
 *
 * Eight shallow teeth (9.5 tips, 7.6 valleys) read as a gear; the six deep lobes
 * this started with read as a flower. The ink is the band between the outer
 * tooth profile and its **true inward offset** (`insetVertices`, 2 units), so the
 * band stays 2 wide on the slanted tooth flanks instead of thinning to
 * `2 * cos(flank)` the way a radial inset would. Both profiles fillet their tips
 * by 0.5; a fillet cuts both boundaries back by the same 0.156 units, which
 * keeps the tip-to-tip gap at exactly 2. The valleys are reflex and stay sharp.
 *
 * This is the fix for the one 16 px failure of the review (`review-checklist` §6,
 * answer 3): the old solid gear covered 192.50 units², 2.4x the set's median and
 * the reason `ink.outlier` exists. The stroke version measures 105.44, inside the
 * 80–110 acceptance range, and the tooth valleys survive at 16 px because the
 * background now shows through them.
 */

import { insetVertices, polygon } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition } from "../construct/types";

const CENTRE: Point = [12, 12];
const TEETH = 8;
const TIP_RADIUS = 9.5;
/** Valleys at 7.6 — the header used to say 7.2, which was documentation drift. */
const VALLEY_RADIUS = 7.6;
const WEIGHT = 2;

const outer: Point[] = [];
const outerFillets: number[] = [];
for (let index = 0; index < TEETH; index += 1) {
  const tipAngle = -90 + index * (360 / TEETH);
  outer.push(polar(tipAngle, TIP_RADIUS));
  outerFillets.push(0.5);
  outer.push(polar(tipAngle + 180 / TEETH, VALLEY_RADIUS));
  outerFillets.push(0);
}

function polar(degrees: number, radius: number): Point {
  const radians = (degrees * Math.PI) / 180;
  return [CENTRE[0] + radius * Math.cos(radians), CENTRE[1] + radius * Math.sin(radians)];
}

/**
 * The same tooth profile, offset inward by exactly one stroke weight.
 *
 * Rotated by one vertex so that `polygon`'s reversal for the hole starts at the
 * top tip rather than at the valley before it: the hole then satisfies the
 * canonical-start convention without a waiver.
 */
const offset = insetVertices(outer, WEIGHT);
const inner: Point[] = [...offset.slice(1), offset[0] as Point];
const outerInnerFillets: number[] = [];
for (let index = 0; index < TEETH; index += 1) {
  outerInnerFillets.push(0.5);
  outerInnerFillets.push(0);
}
const innerFillets: number[] = [...outerInnerFillets.slice(1), outerInnerFillets[0] as number];

export const settings: IconDefinition = {
  id: "settings",
  family: "action",
  concept: "A cog: an eight-tooth gear outline around a toothed opening, drawn as a 2-unit stroke.",
  contours: [
    polygon({
      name: "gear",
      points: outer,
      radius: outerFillets,
      anchors: [CENTRE],
    }),
    polygon({
      name: "gear hole",
      points: inner,
      radius: innerFillets,
      clockwise: false,
      anchors: [CENTRE],
    }),
  ],
};
