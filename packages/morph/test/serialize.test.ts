import { describe, expect, it } from "vitest";

import { parsePathData } from "@fluxionkine/geometry";

import { serializeMorph, serializePolygon } from "../src/serialize";

function ring(coordinates: readonly number[]): Float64Array {
  return Float64Array.from(coordinates);
}

/** Parsed points of a polyline contour, in order. */
function pointsOf(d: string): [number, number][] {
  const shape = parsePathData(d);
  const points: [number, number][] = [];
  for (const contour of shape.contours) {
    for (const segment of contour.segments) {
      if (segment.type === "M" || segment.type === "L") {
        points.push([segment.to[0], segment.to[1]]);
      }
    }
  }
  return points;
}

describe("serializePolygon", () => {
  it("emits M … L … Z with single spaces", () => {
    expect(serializePolygon(ring([0, 0, 10, 0, 10, 10, 0, 10]), 2)).toBe(
      "M 0 0 L 10 0 L 10 10 L 0 10 Z",
    );
  });

  it("uses the ADR-010 number form", () => {
    expect(serializePolygon(ring([0.5, -0.25, 1.5, 0]), 3)).toBe("M .5 -.25 L 1.5 0 Z");
    expect(serializePolygon(ring([1.23456, 2.34567]), 2)).toBe("M 1.23 2.35 Z");
  });

  it("returns an empty string for an empty ring", () => {
    expect(serializePolygon(new Float64Array(0), 3)).toBe("");
  });

  it("is re-parsable", () => {
    const d = serializePolygon(ring([0, 0, 10, 0, 10, 10]), 3);
    const shape = parsePathData(d);
    expect(shape.contours).toHaveLength(1);
    expect(shape.contours[0]!.closed).toBe(true);
    expect(pointsOf(d)).toEqual([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
  });
});

describe("serializeMorph", () => {
  const pair = {
    from: ring([0, 0, 10, 0, 10, 10]),
    to: ring([10, 10, 30, 10, 30, 30]),
  };

  it("returns from's points at t = 0 and to's at t = 1", () => {
    expect(serializeMorph([pair], 0, 3)).toBe("M 0 0 L 10 0 L 10 10 Z");
    expect(serializeMorph([pair], 1, 3)).toBe("M 10 10 L 30 10 L 30 30 Z");
  });

  it("interpolates linearly in between", () => {
    expect(serializeMorph([pair], 0.5, 3)).toBe("M 5 5 L 20 5 L 20 20 Z");
  });

  it("extrapolates outside [0, 1] (ADR-002)", () => {
    expect(serializeMorph([pair], 2, 3)).toBe("M 20 20 L 50 20 L 50 50 Z");
    expect(serializeMorph([pair], -1, 3)).toBe("M -10 -10 L -10 -10 L -10 -10 Z");
  });

  it("separates contours with a single space and keeps one line", () => {
    const second = {
      from: ring([0, 0, 5, 0, 5, 5]),
      to: ring([0, 0, 5, 0, 5, 5]),
    };
    const d = serializeMorph([pair, second], 0, 3);
    expect(d).toBe("M 0 0 L 10 0 L 10 10 Z M 0 0 L 5 0 L 5 5 Z");
    expect(d).not.toContain("\n");
    expect(d.split("Z").length).toBe(3);
  });

  it("writes the requested precision", () => {
    const fractional = {
      from: ring([0.123456, 0.987654]),
      to: ring([1.123456, 1.987654]),
    };
    expect(serializeMorph([fractional], 0, 3)).toBe("M .123 .988 Z");
    expect(serializeMorph([fractional], 0, 1)).toBe("M .1 1 Z");
  });

  it("returns an empty string when there is nothing to draw", () => {
    expect(serializeMorph([], 0.5, 3)).toBe("");
    expect(serializeMorph([{ from: new Float64Array(0), to: new Float64Array(0) }], 0.5, 3)).toBe("");
  });

  it("produces re-parsable output with one closed contour per pair", () => {
    const d = serializeMorph([pair], 0.25, 3);
    const shape = parsePathData(d);
    expect(shape.contours).toHaveLength(1);
    expect(shape.contours[0]!.closed).toBe(true);
    expect(shape.contours[0]!.segments.filter((segment) => segment.type === "L")).toHaveLength(2);
  });

  it("is deterministic", () => {
    expect(serializeMorph([pair], 0.371, 3)).toBe(serializeMorph([pair], 0.371, 3));
  });
});
