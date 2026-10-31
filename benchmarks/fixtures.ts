/**
 * Hand-written benchmark geometry.
 *
 * A 7-contour icon (outer contour + six counter-clockwise holes), which is the
 * median sub-shape count of the reference corpus (ADR-005). Written by hand for
 * this repository; nothing here comes from the licensed corpus.
 */

/** Counter-clockwise square hole. */
function hole(x: number, y: number, size: number): string {
  return `M${x} ${y} V${y + size} H${x + size} V${y} Z`;
}

/** Outer contour of the icon. */
const OUTER = "M0 0 H100 V100 H0 Z";

/** Icon "from": 100 × 100 outer, six 20 × 20 holes. */
export const ICON_A: string = [
  OUTER,
  hole(10, 10, 20),
  hole(40, 10, 20),
  hole(70, 10, 20),
  hole(10, 40, 20),
  hole(40, 40, 20),
  hole(70, 40, 20),
].join(" ");

/** Icon "to": a slightly larger, shifted variant with the same contour count. */
export const ICON_B: string = [
  "M-10 -10 H110 V110 H-10 Z",
  hole(4, 4, 24),
  hole(38, 4, 24),
  hole(72, 4, 24),
  hole(4, 38, 24),
  hole(38, 38, 24),
  hole(72, 38, 24),
].join(" ");

/**
 * Curve-heavy variant: the same 7-contour layout, but every contour is a ring of
 * cubic arcs. Real corpus icons are made of dozens of cubics per contour, which
 * is what makes flattening and refinement the dominant planning cost — the
 * line-only icon above exercises only the fast path.
 */
function arc(
  cx: number,
  cy: number,
  radius: number,
  from: number,
  to: number,
): string {
  // Control-point offset for a circular arc of `delta` radians.
  const delta = to - from;
  const k = (4 / 3) * Math.tan(delta / 4) * radius;
  const startX = cx + radius * Math.cos(from);
  const startY = cy + radius * Math.sin(from);
  const endX = cx + radius * Math.cos(to);
  const endY = cy + radius * Math.sin(to);
  const startTangentX = -Math.sin(from);
  const startTangentY = Math.cos(from);
  const endTangentX = -Math.sin(to);
  const endTangentY = Math.cos(to);
  const c1x = startX + k * startTangentX;
  const c1y = startY + k * startTangentY;
  const c2x = endX - k * endTangentX;
  const c2y = endY - k * endTangentY;
  return `C${c1x} ${c1y} ${c2x} ${c2y} ${endX} ${endY}`;
}

/** Closed ring of `segments` cubic arcs. */
function ringPath(cx: number, cy: number, radius: number, segments: number): string {
  const parts: string[] = [
    `M${cx + radius} ${cy}`,
  ];
  for (let index = 1; index <= segments; index += 1) {
    const from = ((index - 1) / segments) * Math.PI * 2;
    const to = (index / segments) * Math.PI * 2;
    parts.push(arc(cx, cy, radius, from, to));
  }
  parts.push("Z");
  return parts.join(" ");
}

/** Seven contours, 48 cubics each. */
const SEGMENTS = 48;

/** Outer ring plus six hole rings, all curves. */
function denseIcon(outerRadius: number, holeRadius: number): string {
  const contourParts: string[] = [ringPath(50, 50, outerRadius, SEGMENTS)];
  for (const x of [26, 50, 74]) {
    for (const y of [30, 62]) {
      contourParts.push(ringPath(x, y, holeRadius, SEGMENTS));
    }
  }
  return contourParts.join(" ");
}

/** Curve-heavy icon "from": 7 contours × 48 cubics. */
export const DENSE_A: string = denseIcon(48, 8);

/** Curve-heavy icon "to": slightly larger. */
export const DENSE_B: string = denseIcon(52, 9);

/**
 * Counter-clockwise diamond (a square turned 45 degrees), centred on `x, y`.
 *
 * Written as a hole, like `hole()` above: up, left, down, right is
 * counter-clockwise in SVG's y-down space.
 */
function diamond(x: number, y: number, half: number): string {
  return `M${x} ${y - half} L${x - half} ${y} L${x} ${y + half} L${x + half} ${y} Z`;
}

/**
 * The same 7-contour layout as `ICON_A`, turned 45 degrees.
 *
 * Every matched pair is then a pure 45-degree rotation with no shape change, so
 * this is the fixture that makes `rotation: "auto"` (ADR-016) actually rotate,
 * for both the planning and the per-frame benchmark.
 */
export const TURNED_B: string = [
  diamond(50, 50, 50),
  diamond(20, 20, 10),
  diamond(50, 20, 10),
  diamond(80, 20, 10),
  diamond(20, 50, 10),
  diamond(50, 50, 10),
  diamond(80, 50, 10),
].join(" ");
