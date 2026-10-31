/**
 * Filled polygon, optionally with rounded corners.
 *
 * Each corner can be filleted independently (`radius` is one number for every
 * vertex or a per-vertex list, `0` = sharp). A fillet is the circle tangent to
 * both edges: its centre sits on the vertex bisector, its tangent points lie
 * `r / tan(θ/2)` from the vertex, and its sweep is the exterior angle `π − θ`.
 * Arcs are split into pieces of at most 90° by `arcSegments`.
 *
 * Winding: the vertices are reordered so the signed area is positive (clockwise
 * in SVG's y-down space, the outer-contour convention). Pass
 * `clockwise: false` for a hole.
 *
 * Start point: the first fillet's incoming tangent point, or the first vertex
 * when it is sharp (ADR-014 D-04).
 */

import { signedAreaOfPoints } from "@fluxionkine/geometry";
import type { Point, Segment } from "@fluxionkine/geometry";

import { closedContour } from "./contour";
import { arcSegments, dot, magnitude, normalize, polar, subtract } from "./points";
import type { ContourSpec } from "./types";

/** Angles at or beyond these bounds have no usable bisector. */
const COLLINEAR_EPSILON: number = 1e-9;

export interface PolygonOptions {
  /** Vertices in order. At least three. */
  readonly points: readonly Point[];
  /** Fillet radius: one value for all vertices, or one per vertex. Default 0. */
  readonly radius?: number | readonly number[];
  /** `true` (default) for an outer contour, `false` to reverse it into a hole. */
  readonly clockwise?: boolean;
  /** Name used in validation reports. Default `"polygon"`. */
  readonly name?: string;
  /**
   * `true` when the polygon is a filled mark rather than a stroked band (play,
   * a solid heart/star). The corner rule then applies the 2.5 solid cap
   * (ADR-014 revision log) instead of the 1 / 2.6 stroke caps.
   */
  readonly solid?: boolean;
  /**
   * Design keys for the 0.5-grid check. Defaults to the vertices; pass an
   * explicit list when the vertices are derived from a radius and an angle
   * (star, heart), so the grid rule checks what the author actually placed.
   */
  readonly anchors?: readonly Point[];
}

interface Fillet {
  readonly tangentIn: Point;
  readonly centre: Point;
  readonly radius: number;
  readonly startAngle: number;
  readonly sweep: number;
}

/** Normalises an angle difference into `(-π, π]`. */
function minorSweep(angle: number): number {
  let sweep = angle % (Math.PI * 2);
  if (sweep <= -Math.PI) {
    sweep += Math.PI * 2;
  } else if (sweep > Math.PI) {
    sweep -= Math.PI * 2;
  }
  return sweep;
}

function filletAt(previous: Point, vertex: Point, next: Point, wanted: number): Fillet | null {
  if (!(wanted > 0)) {
    return null;
  }
  const back = subtract(previous, vertex);
  const forward = subtract(next, vertex);
  const backLength = magnitude(back);
  const forwardLength = magnitude(forward);
  if (!(backLength > 0) || !(forwardLength > 0)) {
    return null;
  }
  const u = normalize(back);
  const w = normalize(forward);
  const cosine = Math.min(1, Math.max(-1, dot(u, w)));
  const interior = Math.acos(cosine);
  if (interior <= COLLINEAR_EPSILON || interior >= Math.PI - COLLINEAR_EPSILON) {
    return null;
  }

  const reach = Math.tan(interior / 2);
  const maxOffset = Math.min(backLength, forwardLength) * 0.45;
  const radius = Math.min(wanted, maxOffset * reach);
  if (!(radius > 0)) {
    return null;
  }

  const offset = radius / reach;
  const tangentIn: Point = [vertex[0] + u[0] * offset, vertex[1] + u[1] * offset];
  const tangentOut: Point = [vertex[0] + w[0] * offset, vertex[1] + w[1] * offset];
  const bisector = normalize([u[0] + w[0], u[1] + w[1]]);
  if (bisector[0] === 0 && bisector[1] === 0) {
    return null;
  }
  const centreDistance = radius / Math.sin(interior / 2);
  const centre: Point = [
    vertex[0] + bisector[0] * centreDistance,
    vertex[1] + bisector[1] * centreDistance,
  ];
  const startAngle = Math.atan2(tangentIn[1] - centre[1], tangentIn[0] - centre[0]);
  const endAngle = Math.atan2(tangentOut[1] - centre[1], tangentOut[0] - centre[0]);
  return { tangentIn, centre, radius, startAngle, sweep: minorSweep(endAngle - startAngle) };
}

function resolveRadii(radius: number | readonly number[] | undefined, count: number): number[] {
  if (radius === undefined) {
    return new Array<number>(count).fill(0);
  }
  const single = typeof radius === "number" ? radius : undefined;
  if (single !== undefined) {
    if (!Number.isFinite(single) || single < 0) {
      throw new RangeError(`polygon radius must be finite and >= 0, received ${single}`);
    }
    return new Array<number>(count).fill(single);
  }
  const list = radius as readonly number[];
  return Array.from({ length: count }, (_, index) => {
    const value = list[index] ?? 0;
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`polygon radius must be finite and >= 0, received ${value}`);
    }
    return value;
  });
}

/**
 * One closed polygon contour.
 *
 * @throws {RangeError} for fewer than three vertices or a negative radius.
 */
export function polygon(options: PolygonOptions): ContourSpec {
  if (options.points.length < 3) {
    throw new RangeError(`polygon needs at least 3 vertices, received ${options.points.length}`);
  }
  const points = [...options.points];
  const radii = resolveRadii(options.radius, points.length);

  const wantClockwise = options.clockwise !== false;
  const area = signedAreaOfPoints(points.flatMap((vertex) => [vertex[0], vertex[1]]));
  if (area !== 0 && area > 0 !== wantClockwise) {
    points.reverse();
    radii.reverse();
  }

  const count = points.length;
  const fillets = points.map((vertex, index) => {
    const previous = points[(index + count - 1) % count] ?? vertex;
    const next = points[(index + 1) % count] ?? vertex;
    return filletAt(previous, vertex, next, radii[index] ?? 0);
  });

  const startFillet = fillets[0];
  const startPoint =
    startFillet === null || startFillet === undefined ? (points[0] ?? [0, 0]) : startFillet.tangentIn;
  const segments: Segment[] = [{ type: "M", to: startPoint }];
  let current: Point = startPoint;
  const lineTo = (target: Point): void => {
    if (target[0] === current[0] && target[1] === current[1]) {
      return;
    }
    segments.push({ type: "L", to: target });
    current = target;
  };

  for (let index = 0; index < count; index += 1) {
    const fillet = fillets[index];
    const vertex = points[index] ?? [0, 0];
    if (fillet === null || fillet === undefined) {
      lineTo(vertex);
      continue;
    }
    lineTo(fillet.tangentIn);
    segments.push(
      ...arcSegments(fillet.centre, fillet.radius, fillet.startAngle, fillet.startAngle + fillet.sweep),
    );
    current = fillet.tangentIn;
  }
  segments.push({ type: "Z" });

  // Interior angles travel with the contour so `corner.radius-range` can check
  // the fillets without inferring the construct from geometry (ADR-014 §8).
  // A clockwise polygon's convex vertex has cross(prev, next) < 0.
  const angles = points.map((vertex, index) => {
    const previous = points[(index + count - 1) % count] ?? vertex;
    const next = points[(index + 1) % count] ?? vertex;
    return interiorAngleDegrees(previous, vertex, next, wantClockwise);
  });

  return {
    role: wantClockwise ? "outer" : "hole",
    name: options.name ?? "polygon",
    contour: closedContour(segments),
    anchors: options.anchors ?? options.points,
    corner: {
      kind: "polygon",
      radii,
      angles,
      ...(options.solid === true ? { solid: true } : {}),
    },
  };
}

/**
 * Interior angle at `vertex`, in degrees, in the polygon's winding.
 *
 * The angle between the two incident edges is the interior angle for a convex
 * vertex; a reflex vertex reports `360 - that`. Clockwise (positive signed
 * area) polygons have cross(previous, next) < 0 at convex vertices.
 */
function interiorAngleDegrees(previous: Point, vertex: Point, next: Point, clockwise: boolean): number {
  const ax = previous[0] - vertex[0];
  const ay = previous[1] - vertex[1];
  const bx = next[0] - vertex[0];
  const by = next[1] - vertex[1];
  const lengthA = Math.hypot(ax, ay);
  const lengthB = Math.hypot(bx, by);
  if (!(lengthA > 0) || !(lengthB > 0)) {
    return 180;
  }
  const cosine = Math.min(1, Math.max(-1, (ax * bx + ay * by) / (lengthA * lengthB)));
  const small = (Math.acos(cosine) * 180) / Math.PI;
  const cross = ax * by - ay * bx;
  const convex = clockwise ? cross < 0 : cross > 0;
  return convex ? small : 360 - small;
}

/**
 * Offsets a simple polygon's edges inward by `distance` and returns the miter
 * vertices, in the same order.
 *
 * This is the "constant stroke width" construction for a stroked polygon: the
 * inner contour is the true offset of the outer one, so the band stays 2 units
 * wide on slanted flanks too (a radial inset would thin every flank). Used by
 * `settings`, `bookmark` and `file`, whose outline is a polygon ring.
 *
 * The miter is unbounded: an acute corner's offset vertex travels far along the
 * bisector, which is correct for a constant-width band but means the caller
 * should keep offsets well below the shortest edge.
 *
 * @throws {RangeError} for fewer than three vertices or a non-positive distance.
 */
export function insetVertices(points: readonly Point[], distance: number): Point[] {
  if (points.length < 3) {
    throw new RangeError(`inset needs at least 3 vertices, received ${points.length}`);
  }
  if (!Number.isFinite(distance) || !(distance > 0)) {
    throw new RangeError(`inset distance must be finite and > 0, received ${distance}`);
  }
  const area = signedAreaOfPoints(points.flatMap((vertex) => [vertex[0], vertex[1]]));
  const sign = area >= 0 ? 1 : -1;
  const count = points.length;

  const offsetStart: Point[] = [];
  const offsetEnd: Point[] = [];
  const directions: Point[] = [];

  for (let index = 0; index < count; index += 1) {
    const from = points[index] ?? [0, 0];
    const to = points[(index + 1) % count] ?? [0, 0];
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy);
    if (!(length > 0)) {
      throw new RangeError(`inset: edge ${index} has zero length`);
    }
    const normalX = (-dy / length) * sign;
    const normalY = (dx / length) * sign;
    const shiftX = normalX * distance;
    const shiftY = normalY * distance;
    offsetStart.push([from[0] + shiftX, from[1] + shiftY]);
    directions.push([dx / length, dy / length]);
    offsetEnd.push([to[0] + shiftX, to[1] + shiftY]);
  }

  const result: Point[] = [];
  for (let index = 0; index < count; index += 1) {
    const previous = (index + count - 1) % count;
    const a = offsetStart[previous] ?? [0, 0];
    const da = directions[previous] ?? [1, 0];
    const b = offsetStart[index] ?? [0, 0];
    const db = directions[index] ?? [1, 0];
    const denominator = da[0] * db[1] - da[1] * db[0];
    if (Math.abs(denominator) < 1e-12) {
      // Collinear edges: both offsets lie on the same line.
      result.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      continue;
    }
    const t = ((b[0] - a[0]) * db[1] - (b[1] - a[1]) * db[0]) / denominator;
    result.push([a[0] + da[0] * t, a[1] + da[1] * t]);
  }
  return result;
}

export interface StarPointOptions {  readonly centre: Point;
  /** Tip distance from the centre. */
  readonly outerRadius: number;
  /** Valley distance from the centre. */
  readonly innerRadius: number;
  /** Number of points. Default 5. */
  readonly points?: number;
  /** Degrees; `-90` (the default) puts the first tip straight up. */
  readonly rotation?: number;
}

/**
 * Vertices of an n-point star, alternating tip and valley.
 *
 * Star vertices are irrational by construction, so callers pass an explicit
 * `anchors` (usually the centre and the top tip) to `polygon`.
 */
export function starPoints(options: StarPointOptions): Point[] {
  const count = options.points ?? 5;
  if (!Number.isInteger(count) || count < 3) {
    throw new RangeError(`star needs at least 3 points, received ${count}`);
  }
  if (!(options.outerRadius > 0) || !(options.innerRadius > 0)) {
    throw new RangeError("star radii must be positive");
  }
  const rotation = options.rotation ?? -90;
  const step = 360 / count;
  const vertices: Point[] = [];
  for (let index = 0; index < count; index += 1) {
    vertices.push(polar(options.centre, rotation + index * step, options.outerRadius));
    vertices.push(polar(options.centre, rotation + index * step + step / 2, options.innerRadius));
  }
  return vertices;
}
