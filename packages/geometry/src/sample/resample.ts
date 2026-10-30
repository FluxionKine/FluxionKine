/**
 * Fixed-count, arc-length resampling (M2-06).
 *
 * A contour is flattened into a polyline whose arc-length error is bounded, the
 * polyline is resampled at `N` equally spaced arc lengths, and the result is
 * returned as a `SampledContour` (`Float64Array` interleaved `[x0, y0, …]` plus
 * the signed area of the sampled polygon).
 *
 * ## Error bound
 *
 * For a cubic Bézier `B`, `|B| ≤ |control polygon|` and `|chord| ≤ |B|`, so the
 * polyline under-estimates the true length by at most
 * `Σ (control polygon − chord)` over its pieces. The refinement loop splits the
 * piece with the largest such gap until that sum is at most
 * `ARC_LENGTH_TOLERANCE × length`, i.e. **0.01 % of the perimeter** — ten times
 * tighter than the 0.1 % the task card asks for. `arcLength` is the length of
 * that polyline, so its relative error is bounded by the same 1e-4.
 *
 * Degenerate contours (empty, or of zero length) never produce `NaN`: they emit
 * `samples` copies of a single position and set `degenerate`.
 */

import { signedAreaOfPoints } from "../measure/area";
import type { Contour, Point, SampledContour, Shape } from "../types";

/** Resampling options. */
export interface ResampleOptions {
  /** Number of points to emit. Default 64; must be a positive integer. */
  readonly samples?: number;
}

/** Points per contour when `options.samples` is omitted. */
export const DEFAULT_SAMPLES: number = 64;

/**
 * Allowed `Σ (control polygon − chord)` relative to the contour length.
 *
 * 1e-4 = 0.01 % of the perimeter; the task card requires < 0.1 %.
 */
export const ARC_LENGTH_TOLERANCE: number = 1e-4;

/** Safety net: stop refining after this many splits. */
const MAX_SPLITS: number = 100_000;
/** Safety net: stop refining once the polyline has this many pieces. */
const MAX_PIECES: number = 20_000;

interface Piece {
  /** Start point. */
  readonly x0: number;
  readonly y0: number;
  /** First control point. */
  readonly x1: number;
  readonly y1: number;
  /** Second control point. */
  readonly x2: number;
  readonly y2: number;
  /** End point. */
  readonly x3: number;
  readonly y3: number;
  /** Chord length `|P3 − P0|`. */
  readonly length: number;
  /** Control-polygon length minus the chord: bounds the arc-length error. */
  readonly gap: number;
}

function createPiece(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
): Piece {
  const chord = Math.hypot(x3 - x0, y3 - y0);
  const polygon =
    Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
  return { x0, y0, x1, y1, x2, y2, x3, y3, length: chord, gap: Math.max(0, polygon - chord) };
}

/** A straight segment, expressed as a cubic with collinear controls (gap 0). */
function createLinePiece(x0: number, y0: number, x3: number, y3: number): Piece {
  return createPiece(
    x0,
    y0,
    x0 + (x3 - x0) / 3,
    y0 + (y3 - y0) / 3,
    x0 + ((x3 - x0) * 2) / 3,
    y0 + ((y3 - y0) * 2) / 3,
    x3,
    y3,
  );
}

/** Splits a cubic at `t = 0.5` (de Casteljau). */
function splitPiece(piece: Piece): [Piece, Piece] {
  const { x0, y0, x1, y1, x2, y2, x3, y3 } = piece;
  const x01 = (x0 + x1) / 2;
  const y01 = (y0 + y1) / 2;
  const x12 = (x1 + x2) / 2;
  const y12 = (y1 + y2) / 2;
  const x23 = (x2 + x3) / 2;
  const y23 = (y2 + y3) / 2;
  const x012 = (x01 + x12) / 2;
  const y012 = (y01 + y12) / 2;
  const x123 = (x12 + x23) / 2;
  const y123 = (y12 + y23) / 2;
  const xm = (x012 + x123) / 2;
  const ym = (y012 + y123) / 2;

  return [
    createPiece(x0, y0, x01, y01, x012, y012, xm, ym),
    createPiece(xm, ym, x123, y123, x23, y23, x3, y3),
  ];
}

/** Flattens the contour's segments into cubic pieces and remembers the start point. */
function buildPieces(contour: Contour): { pieces: Piece[]; start: Point | null } {
  const pieces: Piece[] = [];
  let start: Point | null = null;
  let startX = 0;
  let startY = 0;
  let currentX = 0;
  let currentY = 0;
  let hasPoint = false;

  for (const segment of contour.segments) {
    switch (segment.type) {
      case "M":
        startX = segment.to[0];
        startY = segment.to[1];
        currentX = startX;
        currentY = startY;
        hasPoint = true;
        if (start === null) {
          start = segment.to;
        }
        break;
      case "L":
        if (!hasPoint) {
          startX = segment.to[0];
          startY = segment.to[1];
          hasPoint = true;
          if (start === null) {
            start = segment.to;
          }
        }
        pieces.push(createLinePiece(currentX, currentY, segment.to[0], segment.to[1]));
        currentX = segment.to[0];
        currentY = segment.to[1];
        break;
      case "C":
        if (!hasPoint) {
          hasPoint = true;
          if (start === null) {
            start = [currentX, currentY];
          }
        }
        pieces.push(createPiece(currentX, currentY, segment.c1[0], segment.c1[1], segment.c2[0], segment.c2[1], segment.to[0], segment.to[1]));
        currentX = segment.to[0];
        currentY = segment.to[1];
        break;
      case "Z":
        if (hasPoint && (currentX !== startX || currentY !== startY)) {
          pieces.push(createLinePiece(currentX, currentY, startX, startY));
        }
        currentX = startX;
        currentY = startY;
        break;
    }
  }

  return { pieces, start };
}

/**
 * Splits the piece with the largest gap until the total gap fits the budget.
 *
 * Work happens once per contour during planning; the polyline usually settles
 * at a few dozen pieces.
 */
function refine(initial: readonly Piece[]): Piece[] {
  const pieces: Piece[] = [...initial];
  let totalGap = 0;
  let totalLength = 0;
  for (const piece of pieces) {
    totalGap += piece.gap;
    totalLength += piece.length;
  }

  let splits = 0;
  while (
    totalGap > ARC_LENGTH_TOLERANCE * totalLength &&
    splits < MAX_SPLITS &&
    pieces.length < MAX_PIECES
  ) {
    splits += 1;
    let bestIndex = -1;
    let bestGap = 0;
    for (let i = 0; i < pieces.length; i += 1) {
      const gap = pieces[i]?.gap ?? 0;
      if (gap > bestGap) {
        bestGap = gap;
        bestIndex = i;
      }
    }
    if (bestIndex < 0) {
      break;
    }
    const piece = pieces[bestIndex];
    if (piece === undefined) {
      break;
    }
    const [left, right] = splitPiece(piece);
    pieces[bestIndex] = left;
    pieces.splice(bestIndex + 1, 0, right);
    totalGap += left.gap + right.gap - piece.gap;
    totalLength += left.length + right.length - piece.length;
  }

  return pieces;
}

/**
 * Resamples one contour at `options.samples` equally spaced arc lengths.
 *
 * Points run from the contour's start point forwards; the closing edge back to
 * the first point is implicit, so `signedArea` is the area of the closed
 * polygon.
 *
 * @throws {RangeError} when `options.samples` is not a positive integer.
 */
export function resampleContour(contour: Contour, options?: ResampleOptions): SampledContour {
  const count = options?.samples ?? DEFAULT_SAMPLES;
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`samples must be a positive integer, received ${count}`);
  }

  const { pieces: initial, start } = buildPieces(contour);
  const pieces = refine(initial);

  const cumulative = new Float64Array(pieces.length + 1);
  for (let i = 0; i < pieces.length; i += 1) {
    cumulative[i + 1] = (cumulative[i] ?? 0) + (pieces[i]?.length ?? 0);
  }
  const arcLength = cumulative[pieces.length] ?? 0;

  if (!(arcLength > 0)) {
    // Degenerate: repeat one position, never NaN.
    const first = pieces[0];
    const originX = start?.[0] ?? first?.x0 ?? 0;
    const originY = start?.[1] ?? first?.y0 ?? 0;
    const points = new Float64Array(count * 2);
    for (let k = 0; k < count; k += 1) {
      points[k * 2] = originX;
      points[k * 2 + 1] = originY;
    }
    return { points, signedArea: 0, arcLength: 0, degenerate: true };
  }

  const points = new Float64Array(count * 2);
  const step = arcLength / count;
  const lastPiece = pieces.length - 1;
  let pieceIndex = 0;

  for (let k = 0; k < count; k += 1) {
    const target = Math.min(k * step, arcLength);
    while (pieceIndex < lastPiece && (cumulative[pieceIndex + 1] ?? 0) <= target) {
      pieceIndex += 1;
    }
    const piece = pieces[pieceIndex];
    if (piece === undefined) {
      break;
    }
    const segmentStart = cumulative[pieceIndex] ?? 0;
    const t = piece.length > 0 ? Math.min(1, Math.max(0, (target - segmentStart) / piece.length)) : 0;
    points[k * 2] = piece.x0 + (piece.x3 - piece.x0) * t;
    points[k * 2 + 1] = piece.y0 + (piece.y3 - piece.y0) * t;
  }

  return {
    points,
    signedArea: signedAreaOfPoints(points),
    arcLength,
    degenerate: false,
  };
}

/** Resamples every contour of a shape, preserving contour order. */
export function resampleShape(shape: Shape, options?: ResampleOptions): SampledContour[] {
  return shape.contours.map((contour) => resampleContour(contour, options));
}
