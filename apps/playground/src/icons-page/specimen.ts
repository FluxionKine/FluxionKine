/**
 * Icon renderers: the plain glyph and the construction loupe.
 *
 * The glyph is a single `<path>` filled with `currentColor`, exactly the shape
 * the writer commits. The loupe draws the same shape over the 24-unit grid and
 * the 2..22 safe area, then lays the validator's view on top: sampled contour
 * outlines (amber for outer, ink dashed for holes), design anchors, the start
 * point and the direction of travel.
 */

import type { IconDefinition } from "@fluxionkine/icons";
import { pathDataOf, sampledPoints } from "@fluxionkine/icons";

import { attrs, svgEl } from "./dom";

/** The four review sizes. Fixed by the task, not by the registry. */
export const ICON_SIZES = [16, 20, 24, 32] as const;

/** Two grounds, in display order: light then dark. */
export const GROUNDS = ["light", "dark"] as const;

const OVERLAY_STEP = 6;

type Role = "outer" | "hole";

function round(value: number): string {
  return value.toFixed(2);
}

/** A plain icon at a true CSS pixel size (`width`/`height` attributes and style). */
export function glyphSvg(icon: IconDefinition, size: number): SVGSVGElement {
  const svg = svgEl("svg", "glyph");
  attrs(svg, {
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    "aria-hidden": "true",
    focusable: "false",
  });
  // Attributes alone can be overridden by a stylesheet; the inline size is the
  // contract that "16 px" in the label means 16 CSS pixels on screen.
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;

  const path = svgEl("path");
  attrs(path, { d: pathDataOf(icon), fill: "currentColor" });
  svg.append(path);
  return svg;
}

function gridPath(commands: readonly string[], className: string): SVGPathElement {
  const path = svgEl("path", className);
  attrs(path, { d: commands.join(""), fill: "none" });
  return path;
}

function roleClass(role: Role): string {
  return role === "outer" ? "overlay-contour--outer" : "overlay-contour--hole";
}

/** `x0 y0 x1 y1 …`, rounded to two decimals. */
function interleaved(points: Float64Array): string {
  const parts: string[] = [];
  for (let index = 0; index + 1 < points.length; index += 2) {
    const x = points[index];
    const y = points[index + 1];
    if (x === undefined || y === undefined) {
      continue;
    }
    parts.push(`${round(x)} ${round(y)}`);
  }
  return parts.join(" ");
}

/** Start dot + tangent arrow for one contour. */
function appendStartMarker(
  svg: SVGSVGElement,
  role: Role,
  points: Float64Array,
): void {
  const x0 = points[0];
  const y0 = points[1];
  const x1 = points[2];
  const y1 = points[3];
  if (x0 === undefined || y0 === undefined) {
    return;
  }
  const dot = svgEl("circle", `overlay-start overlay-start--${role}`);
  attrs(dot, { cx: round(x0), cy: round(y0), r: role === "outer" ? 0.62 : 0.5 });
  svg.append(dot);

  if (x1 === undefined || y1 === undefined) {
    return;
  }
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.hypot(dx, dy);
  if (!(length > 0)) {
    return;
  }
  const ux = dx / length;
  const uy = dy / length;
  const tipX = x0 + ux * 3.1;
  const tipY = y0 + uy * 3.1;
  const backX = x0 + ux * 2.4;
  const backY = y0 + uy * 2.4;
  const normalX = -uy;
  const normalY = ux;

  const shaft = svgEl("line", `overlay-arrow overlay-arrow--${role}`);
  attrs(shaft, {
    x1: round(x0 + ux * 0.85),
    y1: round(y0 + uy * 0.85),
    x2: round(backX),
    y2: round(backY),
  });
  svg.append(shaft);

  const head = svgEl("polygon", `overlay-head overlay-head--${role}`);
  attrs(head, {
    points: [
      `${round(tipX)} ${round(tipY)}`,
      `${round(backX + normalX * 0.55)} ${round(backY + normalY * 0.55)}`,
      `${round(backX - normalX * 0.55)} ${round(backY - normalY * 0.55)}`,
    ].join(" "),
  });
  svg.append(head);
}

/**
 * The construction loupe for one icon.
 *
 * @throws {RangeError} only if the geometry cannot be sampled; the caller draws
 *   a fallback line instead of taking the page down with one bad definition.
 */
export function constructionSvg(icon: IconDefinition): SVGSVGElement {
  const svg = svgEl("svg", "overlay");
  attrs(svg, {
    viewBox: "0 0 24 24",
    "aria-hidden": "true",
    focusable: "false",
    "shape-rendering": "geometricPrecision",
  });
  // Size comes from CSS (120 px desktop, 100 px below 600 px) so the loupe can
  // shrink with the specimen without touching the SVG coordinates.

  // 1-unit grid; every sixth line is a little stronger so the eye can count.
  const minor: string[] = [];
  const major: string[] = [];
  for (let line = 1; line < 24; line += 1) {
    const commands = `M${line} 0V24M0 ${line}H24`;
    (line % OVERLAY_STEP === 0 ? major : minor).push(commands);
  }
  svg.append(gridPath(minor, "overlay-grid overlay-grid--minor"));
  svg.append(gridPath(major, "overlay-grid overlay-grid--major"));

  const frame = svgEl("rect", "overlay-frame");
  attrs(frame, { x: 0.5, y: 0.5, width: 23, height: 23, fill: "none" });
  svg.append(frame);

  // Safe area from ADR-014 §8 rule 13: 2..22 in the 24-unit canvas.
  const safe = svgEl("rect", "overlay-safe");
  attrs(safe, { x: 2, y: 2, width: 20, height: 20, fill: "none" });
  svg.append(safe);

  const silhouette = svgEl("path", "overlay-silhouette");
  attrs(silhouette, { d: pathDataOf(icon) });
  svg.append(silhouette);

  const samples = sampledPoints(icon);
  icon.contours.forEach((spec, index) => {
    const points = samples[index];
    if (points === undefined) {
      return;
    }
    const role: Role = spec.role;

    const outline = svgEl("polyline", `overlay-contour ${roleClass(role)}`);
    attrs(outline, { points: interleaved(points), fill: "none" });
    svg.append(outline);

    for (const anchor of spec.anchors) {
      const mark = svgEl("rect", `overlay-anchor overlay-anchor--${role}`);
      attrs(mark, {
        x: round(anchor[0] - 0.35),
        y: round(anchor[1] - 0.35),
        width: 0.7,
        height: 0.7,
        fill: "none",
      });
      svg.append(mark);
    }

    appendStartMarker(svg, role, points);
  });

  return svg;
}

/** Outer / hole contour counts for a card summary. */
export function roleCounts(icon: IconDefinition): { outer: number; holes: number } {
  let outer = 0;
  for (const spec of icon.contours) {
    if (spec.role === "outer") {
      outer += 1;
    }
  }
  return { outer, holes: icon.contours.length - outer };
}
