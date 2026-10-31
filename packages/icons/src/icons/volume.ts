/**
 * volume — a speaker silhouette with two sound arcs.
 *
 * The cone is one solid polygon (box + flare), marked solid so the corner rule
 * applies the 2.5 cap. The waves are two `arcBand`s 4 units apart in radius, so
 * their bands are 2 apart at every angle; the outer wave's outer edge lands on
 * x = 22, the safe-area edge, and its caps stay inside y 3.2..20.8.
 */

import { arcBand, mergeShapes, polygon } from "../construct/index";
import type { IconDefinition, ComposedShape } from "../construct/types";

const SPEAKER_POINTS = [
  [12, 6],
  [12, 18],
  [7, 14],
  [3, 14],
  [3, 10],
  [7, 10],
] as const;

export const volumeSpeaker: ComposedShape = mergeShapes(
  polygon({
    name: "speaker",
    points: SPEAKER_POINTS,
    radius: [0.8, 0.8, 1, 1, 1, 1],
    solid: true,
  }),
);

export const volume: IconDefinition = {
  id: "volume",
  family: "media",
  concept: "A solid speaker cone with two concentric sound waves to its right.",
  contours: mergeShapes(
    volumeSpeaker,
    arcBand({
      centre: [13, 12],
      radius: 4,
      startAngle: 300,
      endAngle: 420,
      name: "inner wave",
      anchors: [[13, 12]],
    }),
    arcBand({
      centre: [13, 12],
      radius: 8,
      startAngle: 300,
      endAngle: 420,
      name: "outer wave",
      anchors: [[13, 12]],
    }),
  ).contours,
};
