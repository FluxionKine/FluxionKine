/**
 * The construct library (ADR-014 搂6).
 *
 * Every primitive is a pure function of its parameters: no `fs`, no DOM, no
 * `Math.random`, no clock. The same arguments produce byte-identical SVG, which
 * is the property the drift test in `test/generate.test.ts` relies on.
 *
 * Four primitives cover the pilot set 鈥?`pill`, `arcBand`, `ring`, `frame` 鈥? * plus `polygon` for solid marks. `compose` moves them around.
 */

export { arcBand, arcBandThrough } from "./arc-band";
export type { ArcBandOptions, ArcBandThroughOptions } from "./arc-band";
export { closedContour, reverseContour } from "./contour";
export { mergeShapes, mirrorShape, reverseSpec, rotateShape, translateShape } from "./compose";
export { frame } from "./frame";
export type { FrameOptions } from "./frame";
export { pill } from "./pill";
export type { PillOptions } from "./pill";
export {
  DEGREES_TO_RADIANS,
  DEFAULT_WEIGHT,
  add,
  arcSegments,
  cosDegrees,
  cross,
  distance,
  dot,
  magnitude,
  mirrorPoint,
  movePoint,
  normalize,
  point,
  polar,
  rotatePoint,
  scale,
  sinDegrees,
  subtract,
} from "./points";
export { insetVertices, polygon, starPoints } from "./polygon";
export type { PolygonOptions, StarPointOptions } from "./polygon";
export { disc, ring } from "./ring";
export type { DiscOptions, RingOptions } from "./ring";
export type { ComposedShape, ContourRole, ContourSpec, IconDefinition } from "./types";
