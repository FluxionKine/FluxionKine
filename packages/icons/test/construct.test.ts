/**
 * Construct library tests (P1 gate: winding, closure, precision, no
 * self-intersection, and the arc approximation error budget).
 *
 * The primitives are the only place icon geometry comes from, so these tests
 * check the invariants the validator later re-checks on the serialized files 鈥? * but on the in-memory contours, where a failure points at the construct rather
 * than at the writer.
 */

import { boundingBox, resampleContour, signedArea } from "@fluxionkine/geometry";
import type { Contour } from "@fluxionkine/geometry";
import { describe, expect, it } from "vitest";

import {
  arcBand,
  arcSegments,
  disc,
  frame,
  mergeShapes,
  mirrorShape,
  pill,
  polygon,
  reverseContour,
  ring,
  rotateShape,
  starPoints,
  translateShape,
} from "../src/construct/index";
import type { ContourSpec } from "../src/construct/types";
import { pathDataOf } from "../src/write";

function areaOf(spec: ContourSpec): number {
  return signedArea(spec.contour);
}

function boxOf(spec: ContourSpec): { minX: number; minY: number; maxX: number; maxY: number } {
  return boundingBox(spec.contour);
}

describe("pill", () => {
  it("builds a closed, clockwise stadium with four cubics", () => {
    const spec = pill([4, 6], [20, 6]);
    expect(spec.role).toBe("outer");
    expect(spec.contour.closed).toBe(true);
    expect(spec.contour.degenerate).toBe(false);
    expect(areaOf(spec)).toBeGreaterThan(0);
    // 16 x 2 rectangle plus a unit-radius disk. The cubic approximation of a
    // quarter circle bulges ~0.03 % outward, so the area sits a hair above 蟺.
    expect(areaOf(spec)).toBeCloseTo(32 + Math.PI, 2);
    const cubics = spec.contour.segments.filter((segment) => segment.type === "C").length;
    expect(cubics).toBe(4);
    expect(spec.anchors).toEqual([
      [4, 6],
      [20, 6],
    ]);
  });

  it("spans the endpoints plus one radius at each end", () => {
    const spec = pill([4, 6], [20, 6]);
    const box = boxOf(spec);
    expect(box.minX).toBeCloseTo(3, 6);
    expect(box.maxX).toBeCloseTo(21, 6);
    expect(box.minY).toBeCloseTo(5, 6);
    expect(box.maxY).toBeCloseTo(7, 6);
  });

  it("starts at the start cap's tangent point (ADR-014 D-04)", () => {
    const spec = pill([4, 6], [20, 6]);
    const first = spec.contour.segments[0];
    expect(first?.type).toBe("M");
    if (first?.type === "M") {
      expect(first.to[0]).toBeCloseTo(4, 9);
      expect(first.to[1]).toBeCloseTo(5, 9);
    }
  });

  it("keeps a diagonal capsule clockwise and closed", () => {
    const spec = pill([6.6967, 6.6967], [17.3033, 17.3033]);
    expect(spec.contour.closed).toBe(true);
    expect(areaOf(spec)).toBeGreaterThan(0);
    const sampled = resampleContour(spec.contour, { samples: 64 });
    expect(sampled.degenerate).toBe(false);
    expect(sampled.arcLength).toBeGreaterThan(0);
  });

  it("rejects degenerate parameters", () => {
    expect(() => pill([4, 6], [4, 6])).toThrow(RangeError);
    expect(() => pill([4, 6], [20, 6], { weight: 0 })).toThrow(RangeError);
  });
});

describe("arcBand", () => {
  it("builds a clockwise half ring with round caps", () => {
    const spec = arcBand({ centre: [12, 12], radius: 4, startAngle: 180, endAngle: 360 });
    expect(spec.role).toBe("outer");
    expect(spec.contour.closed).toBe(true);
    expect(areaOf(spec)).toBeGreaterThan(0);
    // Outer 5, inner 3, half annulus: (蟺/2)(25 鈭?9) = 8蟺, plus the two caps.
    expect(areaOf(spec)).toBeCloseTo(8 * Math.PI + Math.PI, 1);

    const box = boxOf(spec);
    expect(box.minX).toBeCloseTo(7, 6);
    expect(box.maxX).toBeCloseTo(17, 6);
    expect(box.minY).toBeCloseTo(7, 6);
    expect(box.maxY).toBeCloseTo(13, 6);
  });

  it("splits the sweep into pieces of at most 90 degrees", () => {
    const half = arcBand({ centre: [12, 12], radius: 4, startAngle: 180, endAngle: 360 });
    const quarter = arcBand({ centre: [12, 12], radius: 4, startAngle: 270, endAngle: 360 });
    const cubics = (spec: ContourSpec): number =>
      spec.contour.segments.filter((segment) => segment.type === "C").length;
    // 2 cap halves + 2 outer pieces + 2 inner pieces.
    expect(cubics(half)).toBe(8);
    // 2 caps + 1 outer piece + 1 inner piece.
    expect(cubics(quarter)).toBe(6);
  });

  it("rejects a sweep in the wrong direction and a band that folds", () => {
    expect(() => arcBand({ centre: [12, 12], radius: 4, startAngle: 360, endAngle: 180 })).toThrow(RangeError);
    expect(() => arcBand({ centre: [12, 12], radius: 1, startAngle: 180, endAngle: 360 })).toThrow(RangeError);
  });
});

describe("arcSegments", () => {
  it("keeps the radial error under 0.03% of the radius", () => {
    const radius = 5;
    const centre = [12, 12] as const;
    const segments = arcSegments(centre, radius, 0, Math.PI / 2);
    expect(segments).toHaveLength(1);
    const segment = segments[0];
    expect(segment?.type).toBe("C");
    if (segment?.type !== "C") {
      return;
    }
    const [x0, y0] = [centre[0] + radius, centre[1]];
    let worst = 0;
    for (let step = 0; step <= 32; step += 1) {
      const t = step / 32;
      const mt = 1 - t;
      const x =
        mt * mt * mt * x0 +
        3 * mt * mt * t * segment.c1[0] +
        3 * mt * t * t * segment.c2[0] +
        t * t * t * segment.to[0];
      const y =
        mt * mt * mt * y0 +
        3 * mt * mt * t * segment.c1[1] +
        3 * mt * t * t * segment.c2[1] +
        t * t * t * segment.to[1];
      const error = Math.abs(Math.hypot(x - centre[0], y - centre[1]) - radius) / radius;
      worst = Math.max(worst, error);
    }
    expect(worst).toBeLessThan(3e-4);
  });
});

describe("ring", () => {
  it("returns an outer contour and a counter-clockwise hole", () => {
    const [outer, hole] = ring({ centre: [12, 12], radius: 5, weight: 2 });
    expect(outer).toBeDefined();
    expect(hole).toBeDefined();
    if (outer === undefined || hole === undefined) {
      return;
    }
    expect(outer.role).toBe("outer");
    expect(hole.role).toBe("hole");
    expect(areaOf(outer)).toBeGreaterThan(0);
    expect(areaOf(hole)).toBeLessThan(0);
    expect(Math.abs(areaOf(outer))).toBeCloseTo(Math.PI * 36, 1);
    expect(Math.abs(areaOf(hole))).toBeCloseTo(Math.PI * 16, 1);
    const holeBox = boxOf(hole);
    expect(holeBox.minY).toBeCloseTo(8, 6);
    expect(holeBox.maxY).toBeCloseTo(16, 6);
  });
});

describe("frame", () => {
  it("returns a rounded outer box and a reversed inner box", () => {
    // The box is the centreline box: the weight extends half either side.
    const specs = frame({ x: 4, y: 4, width: 16, height: 16, radius: 2 });
    const [outer, hole] = specs;
    expect(specs).toHaveLength(2);
    if (outer === undefined || hole === undefined) {
      return;
    }
    expect(areaOf(outer)).toBeGreaterThan(0);
    expect(areaOf(hole)).toBeLessThan(0);
    const outerBox = boxOf(outer);
    expect(outerBox.minX).toBeCloseTo(3, 6);
    expect(outerBox.maxX).toBeCloseTo(21, 6);
    // Stroke = weight: the hole is inset by the full 2 units, not half of it.
    const holeBox = boxOf(hole);
    expect(holeBox.minX).toBeCloseTo(5, 6);
    expect(holeBox.maxX).toBeCloseTo(19, 6);
    expect(holeBox.minY).toBeCloseTo(5, 6);
    expect(holeBox.maxY).toBeCloseTo(19, 6);
  });

  it("rejects a box that is not larger than the weight", () => {
    expect(() => frame({ x: 3, y: 3, width: 2, height: 18 })).toThrow(RangeError);
  });
});

describe("disc", () => {
  it("is a filled clockwise circle on the grid", () => {
    const spec = disc({ centre: [12, 8], radius: 2 });
    expect(spec.role).toBe("outer");
    expect(areaOf(spec)).toBeCloseTo(Math.PI * 4, 1);
    const box = boxOf(spec);
    expect(box.minY).toBeCloseTo(6, 6);
    expect(box.maxY).toBeCloseTo(10, 6);
  });

  it("rejects a non-positive radius", () => {
    expect(() => disc({ centre: [12, 8], radius: 0 })).toThrow(RangeError);
  });
});

describe("polygon", () => {
  const triangle = [
    [8, 5],
    [19, 12],
    [8, 19],
  ] as const;

  it("orders the vertices clockwise", () => {
    const spec = polygon({ points: triangle });
    expect(areaOf(spec)).toBeGreaterThan(0);
    expect(spec.contour.segments.filter((segment) => segment.type === "C")).toHaveLength(0);
  });

  it("rounds corners to the requested radius", () => {
    const sharp = polygon({ points: triangle });
    const rounded = polygon({ points: triangle, radius: 1.5 });
    expect(areaOf(rounded)).toBeLessThan(areaOf(sharp));
    expect(areaOf(rounded)).toBeGreaterThan(areaOf(sharp) * 0.85);
    const cubics = rounded.contour.segments.filter((segment) => segment.type === "C").length;
    // 60-degree corners turn 120 degrees, so each fillet needs two pieces.
    expect(cubics).toBe(6);
  });

  it("reverses into a hole when asked", () => {
    const hole = polygon({ points: triangle, clockwise: false });
    expect(hole.role).toBe("hole");
    expect(areaOf(hole)).toBeLessThan(0);
  });

  it("rejects fewer than three vertices", () => {
    expect(() => polygon({ points: [[8, 5], [19, 12]] })).toThrow(RangeError);
  });
});

describe("starPoints", () => {
  it("alternates tip and valley, starting straight up", () => {
    const vertices = starPoints({ centre: [12, 12], outerRadius: 9, innerRadius: 4 });
    expect(vertices).toHaveLength(10);
    expect(vertices[0]?.[0]).toBeCloseTo(12, 9);
    expect(vertices[0]?.[1]).toBeCloseTo(3, 9);
    const second = vertices[1];
    // Valley at 鈭?0 + 36 degrees, four units out.
    expect(second?.[0]).toBeCloseTo(12 + 4 * Math.cos((-54 * Math.PI) / 180), 6);
    expect(second?.[1]).toBeCloseTo(12 + 4 * Math.sin((-54 * Math.PI) / 180), 6);
  });
});

describe("compose", () => {
  it("rotates by 90 degrees exactly", () => {
    const shape = { contours: [pill([4, 6], [20, 6])] };
    const rotated = rotateShape(shape, 90, [12, 12]);
    const anchor = rotated.contours[0]?.anchors[0];
    expect(anchor?.[0]).toBe(18);
    expect(anchor?.[1]).toBe(4);
  });

  it("preserves winding through a mirror by reversing the contour", () => {
    const shape = { contours: [pill([4, 6], [20, 6])] };
    const mirrored = mirrorShape(shape, "x", 12);
    const spec = mirrored.contours[0];
    expect(spec).toBeDefined();
    if (spec === undefined) {
      return;
    }
    expect(areaOf(spec)).toBeGreaterThan(0);
    expect(areaOf(spec)).toBeCloseTo(32 + Math.PI, 2);
    const box = boxOf(spec);
    expect(box.minX).toBeCloseTo(3, 6);
    expect(box.maxX).toBeCloseTo(21, 6);
  });

  it("translates every coordinate and anchor", () => {
    const shape = { contours: [pill([4, 6], [20, 6])] };
    const moved = translateShape(shape, [1, 2]);
    expect(moved.contours[0]?.anchors[0]).toEqual([5, 8]);
    const box = boxOf(moved.contours[0] as ContourSpec);
    expect(box.minX).toBeCloseTo(4, 6);
  });

  it("merges shapes and bare contour lists", () => {
    const merged = mergeShapes({ contours: [pill([4, 6], [20, 6])] }, [
      pill([4, 18], [20, 18]),
    ]);
    expect(merged.contours).toHaveLength(2);
  });
});

describe("reverseContour", () => {
  it("negates the area and keeps the bounding box", () => {
    const spec = pill([4, 6], [20, 6]);
    const reversed = reverseContour(spec.contour);
    expect(signedArea(reversed)).toBeCloseTo(-areaOf(spec), 6);
    const before = boundingBox(spec.contour);
    const after = boundingBox(reversed);
    expect(after.minX).toBeCloseTo(before.minX, 6);
    expect(after.minY).toBeCloseTo(before.minY, 6);
    expect(after.maxX).toBeCloseTo(before.maxX, 6);
    expect(after.maxY).toBeCloseTo(before.maxY, 6);
    expect(reversed.closed).toBe(true);
  });

  it("is an involution up to the start point", () => {
    const spec = frame({ x: 3, y: 3, width: 18, height: 18, radius: 2 })[0];
    expect(spec).toBeDefined();
    if (spec === undefined) {
      return;
    }
    const twice: Contour = reverseContour(reverseContour(spec.contour));
    expect(signedArea(twice)).toBeCloseTo(signedArea(spec.contour), 6);
  });
});

describe("determinism", () => {
  it("produces identical path data for identical parameters", () => {
    const build = (): string =>
      pathDataOf({
        contours: [
          pill([4, 6], [20, 6]),
          ...ring({ centre: [12, 12], radius: 5 }),
          ...frame({ x: 3, y: 3, width: 18, height: 18 }),
          arcBand({ centre: [12, 12], radius: 4, startAngle: 180, endAngle: 360 }),
          polygon({ points: [[8, 5], [19, 12], [8, 19]], radius: 1 }),
        ],
      });
    expect(build()).toBe(build());
  });
});
