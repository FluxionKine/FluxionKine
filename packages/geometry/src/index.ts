/**
 * @fluxionkine/geometry — pure path math.
 *
 * No DOM, no time, no framework, no dependency on other FluxionKine packages
 * (ADR-004). Every export is a pure function over numbers and plain objects, so
 * the package runs unchanged in Node, Bun, workers and browsers.
 *
 * The pipeline is: path data / primitives -> `Shape` -> measure -> sample.
 * Document-level concerns (finding a `<path>` inside a `<g>`, applying
 * transforms) belong to the caller, not here.
 */

// ── Types ───────────────────────────────────────────────────────────────────
export type { Contour, Point, SampledContour, Segment, Shape } from "./types";

// ── Errors ──────────────────────────────────────────────────────────────────
export { PathSyntaxError, UnsupportedPathCommandError } from "./errors";

// ── Path data ───────────────────────────────────────────────────────────────
export { PATH_COMMAND_ARITY, tokenizePathData } from "./path/lexer";
export type { PathCommandLetter, PathCommandToken, PathNumberToken, PathToken } from "./path/lexer";
export { normalizePathData, normalizeTokens } from "./path/normalize";
export { parsePathData, shapeFromContours } from "./shape";

// ── Primitives ──────────────────────────────────────────────────────────────
export { KAPPA, circle, ellipse, line, polygon, polyline, rect } from "./primitives";

// ── Measure ─────────────────────────────────────────────────────────────────
export { signedArea, signedAreaOfPoints } from "./measure/area";
export { boundingBox, shapeBoundingBox } from "./measure/bounds";
export type { BoundingBox } from "./measure/bounds";
export { centroid } from "./measure/centroid";
export { classifyContours, pointInPolygon } from "./measure/nesting";
export type { ContourNesting, NestingOptions } from "./measure/nesting";
export { perimeter } from "./measure/perimeter";

// ── Align ───────────────────────────────────────────────────────────────────
export { alignContours } from "./align/align";
export type { AlignmentResult } from "./align/align";
export { collapseSurplus, collapseToPoint } from "./align/fallback";
export type { CollapseOptions } from "./align/fallback";

// ── Match ───────────────────────────────────────────────────────────────────
export { matchContours } from "./match/match";
export type { ContourMatch, MatchOptions, MatchResult, MatchSolver, MatchStrategy } from "./match/match";

// ── Sample ──────────────────────────────────────────────────────────────────
export { ARC_LENGTH_TOLERANCE, DEFAULT_SAMPLES, resampleContour, resampleShape } from "./sample/resample";
export type { ResampleOptions } from "./sample/resample";
export {
  DEFAULT_ADAPTIVE_MAX_SAMPLES,
  DEFAULT_ADAPTIVE_MIN_SAMPLES,
  DEFAULT_ADAPTIVE_TOLERANCE,
  adaptiveSampleCount,
} from "./sample/adaptive";
export type { AdaptiveSamplingOptions } from "./sample/adaptive";
