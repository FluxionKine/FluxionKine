/**
 * Writer tests (P1 gate: precision, byte layout, round-trip).
 *
 * The format is a contract, not a preference: the migration test compares the
 * committed `menu.svg` / `close.svg` byte for byte, so a change here has to be
 * a deliberate one.
 */

import { parsePathData } from "@fluxionkine/geometry";
import type { Contour, Segment } from "@fluxionkine/geometry";
import { describe, expect, it } from "vitest";

import { closedContour, pill } from "../src/construct/index";
import {
  SOURCE_PRECISION,
  SUBPATH_SEPARATOR,
  pathDataOf,
  pathDataOfContour,
  svgOf,
} from "../src/write";

function contourOf(segments: readonly Segment[]): Contour {
  return closedContour(segments);
}

describe("pathDataOfContour", () => {
  it("writes M L C Z with single spaces and absolute coordinates", () => {
    const contour = contourOf([
      { type: "M", to: [0, 0] },
      { type: "L", to: [10, 0] },
      { type: "C", c1: [11, 0], c2: [12, 1], to: [12, 2] },
      { type: "Z" },
    ]);
    expect(pathDataOfContour(contour)).toBe("M0 0 L10 0 C11 0 12 1 12 2 Z");
  });

  it("uses the ADR-010 source tier: two decimals, no trailing zeros, no leading zero", () => {
    expect(SOURCE_PRECISION).toBe(2);
    const contour = contourOf([
      { type: "M", to: [0.5, -0.25] },
      { type: "L", to: [1.234, 20] },
      { type: "L", to: [0, 0] },
      { type: "Z" },
    ]);
    expect(pathDataOfContour(contour)).toBe("M.5 -.25 L1.23 20 L0 0 Z");
  });

  it("prints negative zero as 0", () => {
    const contour = contourOf([
      { type: "M", to: [-0, -0] },
      { type: "L", to: [1, 1] },
      { type: "L", to: [0, 1] },
      { type: "Z" },
    ]);
    expect(pathDataOfContour(contour)).toBe("M0 0 L1 1 L0 1 Z");
  });
});

describe("pathDataOf", () => {
  it("separates sub-paths with a newline and the continuation indent", () => {
    const shape = {
      contours: [pill([4, 6], [20, 6]), pill([4, 18], [20, 18])],
    };
    const d = pathDataOf(shape);
    expect(SUBPATH_SEPARATOR).toBe("\n    ");
    expect(d.split(SUBPATH_SEPARATOR)).toHaveLength(2);
    expect(d).toContain("Z\n    M");
  });
});

describe("svgOf", () => {
  const icon = {
    id: "fixture",
    family: "test",
    concept: "one bar",
    contours: [pill([4, 12], [20, 12])],
  };

  it("emits the fixed document shape with a trailing newline", () => {
    const svg = svgOf(icon);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">\n')).toBe(true);
    expect(svg).toContain("  <title>fixture</title>\n");
    expect(svg).toContain('  <path fill="currentColor" d="M');
    expect(svg.endsWith('"/>\n</svg>\n')).toBe(true);
    expect(svg.match(/<path/g)).toHaveLength(1);
  });

  it("round-trips through the geometry parser", () => {
    const svg = svgOf(icon);
    const match = /d="([^"]+)"/.exec(svg);
    expect(match?.[1]).toBeDefined();
    const shape = parsePathData(match?.[1] ?? "");
    expect(shape.contours).toHaveLength(1);
    expect(shape.contours[0]?.closed).toBe(true);
    const first = shape.contours[0]?.segments[0];
    expect(first?.type).toBe("M");
    if (first?.type === "M") {
      expect(first.to).toEqual([4, 11]);
    }
  });
});
