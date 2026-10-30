/**
 * Cubic flattening shared by sampling and measurement (internal).
 *
 * A contour is cut into cubic pieces and refined until the polyline is a
 * faithful stand-in for the curve. Sampling (`sample/resample.ts`), perimeter
 * and centroid all read the same polyline, so the three can never disagree
 * about what a contour's length or shape is.
 *
 * The refinement bound is the same one documented on `ARC_LENGTH_TOLERANCE`:
 * `Σ (control polygon − chord) ≤ FLATTEN_TOLERANCE × length`, which bounds the
 * polyline's arc-length error at 0.01 % of the perimeter.
 */

import type { Contour, Point } from "../types";

/** Allowed `Σ (control polygon − chord)` relative to the contour length. */
export const FLATTEN_TOLERANCE: number = 1e-4;

/** Safety net: stop refining after this many splits. */
const MAX_SPLITS: number = 100_000;
/** Safety net: stop refining once the polyline has this many pieces. */
const MAX_PIECES: number = 20_000;

/** One cubic piece of the flattened contour (lines are collinear cubics). */
export interface Piece {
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

/** A contour with its error-bounded polyline. */
export interface FlattenedContour {
  readonly pieces: readonly Piece[];
  /** First moveto of the contour, or `null` when it has no segments. */
  readonly start: Point | null;
  /** Polyline length in user units. */
  readonly length: number;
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
        pieces.push(
          createPiece(
            currentX,
            currentY,
            segment.c1[0],
            segment.c1[1],
            segment.c2[0],
            segment.c2[1],
            segment.to[0],
            segment.to[1],
          ),
        );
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
    totalGap > FLATTEN_TOLERANCE * totalLength &&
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

/** Flattens a contour into an error-bounded polyline. */
export function flattenContour(contour: Contour): FlattenedContour {
  const { pieces, start } = buildPieces(contour);
  const refined = refine(pieces);
  let length = 0;
  for (const piece of refined) {
    length += piece.length;
  }
  return { pieces: refined, start, length };
}

/** Cumulative chord length at the start of every piece, plus the total. */
export function cumulativeLengths(pieces: readonly Piece[]): Float64Array {
  const cumulative = new Float64Array(pieces.length + 1);
  for (let i = 0; i < pieces.length; i += 1) {
    cumulative[i + 1] = (cumulative[i] ?? 0) + (pieces[i]?.length ?? 0);
  }
  return cumulative;
}

/**
 * Interleaved `[x0, y0, …]` polyline through the pieces' endpoints.
 *
 * The last point repeats the start for a closed contour, which contributes a
 * zero shoelace term and keeps area/centroid code simple.
 */
export function piecesToPolyline(pieces: readonly Piece[]): Float64Array {
  const coordinates = new Float64Array((pieces.length + 1) * 2);
  for (let i = 0; i < pieces.length; i += 1) {
    const piece = pieces[i];
    coordinates[i * 2] = piece?.x0 ?? 0;
    coordinates[i * 2 + 1] = piece?.y0 ?? 0;
  }
  const last = pieces[pieces.length - 1];
  coordinates[pieces.length * 2] = last?.x3 ?? 0;
  coordinates[pieces.length * 2 + 1] = last?.y3 ?? 0;
  return coordinates;
}
