/**
 * unlock — the lock body with the shackle swung open.
 *
 * Same body, same shackle geometry as `lock`: the arch is **rotated 32° about
 * its left attachment point**, so one leg stays in the body and the other lifts
 * clear. That keeps the contour count and the contour length identical across the
 * morph — the pair is a pure rotation of one contour, which is the smoothest
 * case `alignContours` can be handed (spec §5, "isomorphic pairs").
 *
 * The pivot is the declared design key: it is the point the author attached, and
 * the only part of the rotated band that stays on the grid.
 */

import { arcBand, frame, mergeShapes, rotateShape } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition, ComposedShape } from "../construct/types";

const PIVOT: Point = [8, 10.5];

/** The closed arch, identical to `lock`'s, pivoted instead of re-drawn. */
const swung: ComposedShape = rotateShape(
  {
    contours: [
      arcBand({
        centre: [12, 10.5],
        radius: 4,
        startAngle: 180,
        endAngle: 360,
        name: "shackle",
        anchors: [PIVOT],
      }),
    ],
  },
  -32,
  PIVOT,
);

export const unlock: IconDefinition = {
  id: "unlock",
  family: "action",
  concept: "A padlock whose shackle is swung open about its left hinge.",
  contours: mergeShapes(
    frame({ x: 6, y: 10.5, width: 12, height: 7, radius: 2, name: "body" }),
    swung,
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "shackle",
      reason:
        "The shackle is lock's band rotated 32 degrees about the hinge, so it inherits the rotated start point (ADR-014 D-04).",
    },
  ],
};
