/**
 * Shape-level composition: translate, rotate, mirror, merge.
 *
 * Transforms act on **coordinates**, never on a `transform` attribute (spec
 * §3.2): every icon ships final absolute geometry, which is what lets the
 * morph planner and the preview page compare and align shapes without parsing
 * matrices.
 *
 * Rotation preserves winding, so roles are unchanged. A mirror flips it, so
 * `mirrorShape` reverses every contour afterwards — otherwise an outer contour
 * would come back as a hole under nonzero fill (ADR-014 §6).
 */

import type { Contour, Point, Segment } from "@fluxionkine/geometry";

import { reverseContour } from "./contour";
import { mirrorPoint, movePoint, rotatePoint } from "./points";
import type { ComposedShape, ContourSpec } from "./types";

/** Applies `transform` to every coordinate of one contour. */
function mapContour(contour: Contour, transform: (p: Point) => Point): Contour {
  const segments: Segment[] = contour.segments.map((segment): Segment => {
    if (segment.type === "M" || segment.type === "L") {
      return { type: segment.type, to: transform(segment.to) };
    }
    if (segment.type === "C") {
      return {
        type: "C",
        c1: transform(segment.c1),
        c2: transform(segment.c2),
        to: transform(segment.to),
      };
    }
    return { type: "Z" };
  });
  return { segments, closed: contour.closed, degenerate: contour.degenerate };
}

function mapSpec(spec: ContourSpec, transform: (p: Point) => Point): ContourSpec {
  return {
    role: spec.role,
    name: spec.name,
    contour: mapContour(spec.contour, transform),
    anchors: spec.anchors.map(transform),
  };
}

/** Anything `mergeShapes` can flatten: a shape, a contour list, or one contour. */
export type ShapeInput = ComposedShape | readonly ContourSpec[] | ContourSpec;

/**
 * Concatenates icons, contour lists and single contours, in order.
 *
 * Accepting a bare `ContourSpec` is what lets an icon read as
 * `mergeShapes(pill(...), arcBand(...))` instead of wrapping every primitive in
 * an array.
 */
export function mergeShapes(...shapes: readonly ShapeInput[]): ComposedShape {
  const contours: ContourSpec[] = [];
  for (const shape of shapes) {
    if (Array.isArray(shape)) {
      contours.push(...(shape as readonly ContourSpec[]));
    } else if ("contours" in shape) {
      contours.push(...(shape as ComposedShape).contours);
    } else {
      contours.push(shape as ContourSpec);
    }
  }
  return { contours };
}

/** Moves every coordinate by `delta`. */
export function translateShape(shape: ComposedShape, delta: Point): ComposedShape {
  return { contours: shape.contours.map((spec) => mapSpec(spec, (p) => movePoint(p, delta))) };
}

/**
 * Rotates about `about` by `degrees` (positive = clockwise on screen).
 *
 * Multiples of 90° use exact cosine and sine, so grid-aligned anchors stay on
 * the 0.5 grid after the rotation.
 */
export function rotateShape(shape: ComposedShape, degrees: number, about: Point): ComposedShape {
  return { contours: shape.contours.map((spec) => mapSpec(spec, (p) => rotatePoint(p, degrees, about))) };
}

/**
 * Mirrors across the vertical axis `x = at` (`axis: "x"`) or the horizontal
 * axis `y = at` (`axis: "y"`), then reverses each contour so roles keep their
 * winding.
 */
export function mirrorShape(shape: ComposedShape, axis: "x" | "y", at: number): ComposedShape {
  return {
    contours: shape.contours.map((spec) => {
      const mirrored = mapSpec(spec, (p) => mirrorPoint(p, axis, at));
      return { ...mirrored, contour: reverseContour(mirrored.contour) };
    }),
  };
}

/** Reverses one contour's winding without moving it. */
export function reverseSpec(spec: ContourSpec): ContourSpec {
  return { ...spec, contour: reverseContour(spec.contour) };
}
