/**
 * Contour construction and reversal.
 *
 * `reverseContour` exists because a mirror flips orientation: a clockwise outer
 * contour becomes counter-clockwise, which would turn it into a hole under
 * nonzero fill. `compose.mirrorShape` reverses every contour back, so a shape's
 * declared roles survive any transform in this package (ADR-014 §6).
 */

import type { Contour, Point, Segment } from "@fluxionkine/geometry";

/** Wraps segments into a closed, non-degenerate contour. */
export function closedContour(segments: readonly Segment[]): Contour {
  return { segments: [...segments], closed: true, degenerate: false };
}

interface Edge {
  readonly kind: "L" | "C";
  readonly to: Point;
  readonly c1?: Point;
  readonly c2?: Point;
}

/**
 * Reverses a closed contour's winding, keeping its start point.
 *
 * The implicit closing edge (last point → start) is emitted first when it has
 * length and dropped when the path already ends where it began — which is how
 * every primitive in this package writes its caps.
 */
export function reverseContour(contour: Contour): Contour {
  const head = contour.segments[0];
  if (head === undefined || head.type !== "M") {
    return contour;
  }
  const start = head.to;

  const edges: Edge[] = [];
  let last: Point = start;
  for (const segment of contour.segments) {
    if (segment.type === "L") {
      edges.push({ kind: "L", to: segment.to });
      last = segment.to;
    } else if (segment.type === "C") {
      edges.push({ kind: "C", to: segment.to, c1: segment.c1, c2: segment.c2 });
      last = segment.to;
    }
  }

  /** Vertex the edge at `index` starts from, in the original direction. */
  const fromOf = (index: number): Point => {
    if (index === 0) {
      return start;
    }
    return edges[index - 1]?.to ?? start;
  };

  const reversed: Segment[] = [{ type: "M", to: start }];
  if (last[0] !== start[0] || last[1] !== start[1]) {
    reversed.push({ type: "L", to: last });
  }

  for (let index = edges.length - 1; index >= 0; index -= 1) {
    const edge = edges[index];
    if (edge === undefined) {
      continue;
    }
    const to = fromOf(index);
    if (edge.kind === "L") {
      reversed.push({ type: "L", to });
    } else if (edge.c1 !== undefined && edge.c2 !== undefined) {
      reversed.push({ type: "C", c1: edge.c2, c2: edge.c1, to });
    }
  }

  const tail = reversed[reversed.length - 1];
  // A closing *line* that lands exactly on the start is redundant with `Z`;
  // a curve that does so is real geometry (a corner arc) and must stay.
  if (tail !== undefined && tail.type === "L" && tail.to[0] === start[0] && tail.to[1] === start[1]) {
    reversed.pop();
  }
  reversed.push({ type: "Z" });
  return { segments: reversed, closed: true, degenerate: false };
}
