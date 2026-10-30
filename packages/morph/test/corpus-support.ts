/// <reference types="node" />
/**
 * Corpus → `Shape` bridge for the opt-in morph scan (M3-04).
 *
 * Uses the development-only document harness in `tooling/corpus` (regex
 * extraction, no DOM) and the published geometry API. Nothing here is exported
 * from the package or reachable from `src/`; it exists so the morph scan can
 * read the licensed corpus without copying any of it into the repository.
 */

import { readFileSync } from "node:fs";

import {
  circle,
  ellipse,
  line,
  parsePathData,
  polygon,
  polyline,
  rect,
  shapeFromContours,
} from "@fluxionkine/geometry";
import type { Contour, Shape } from "@fluxionkine/geometry";

import { extractSvgDocument, parsePointsAttribute } from "../../../tooling/corpus/extract";
import type { ExtractedElement } from "../../../tooling/corpus/extract";

function numberAttribute(attributes: Record<string, string>, name: string, fallback: number): number {
  const raw = attributes[name];
  if (raw === undefined) {
    return fallback;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

/** Converts one document element into contours through the public geometry API. */
function elementContours(element: ExtractedElement): readonly Contour[] {
  const attributes = element.attributes as Record<string, string>;
  switch (element.name) {
    case "path": {
      const d = attributes.d;
      return d === undefined || d.trim().length === 0 ? [] : parsePathData(d).contours;
    }
    case "circle":
      return [
        circle(
          numberAttribute(attributes, "cx", 0),
          numberAttribute(attributes, "cy", 0),
          numberAttribute(attributes, "r", 0),
        ),
      ];
    case "ellipse":
      return [
        ellipse(
          numberAttribute(attributes, "cx", 0),
          numberAttribute(attributes, "cy", 0),
          numberAttribute(attributes, "rx", 0),
          numberAttribute(attributes, "ry", 0),
        ),
      ];
    case "rect": {
      const rx = attributes.rx === undefined ? undefined : numberAttribute(attributes, "rx", 0);
      const ry = attributes.ry === undefined ? undefined : numberAttribute(attributes, "ry", 0);
      return [
        rect(
          numberAttribute(attributes, "x", 0),
          numberAttribute(attributes, "y", 0),
          numberAttribute(attributes, "width", 0),
          numberAttribute(attributes, "height", 0),
          rx ?? ry ?? 0,
          ry ?? rx ?? 0,
        ),
      ];
    }
    case "polygon":
      return [polygon(parsePointsAttribute(attributes.points ?? ""))];
    case "polyline":
      return [polyline(parsePointsAttribute(attributes.points ?? ""))];
    case "line":
      return [
        line(
          numberAttribute(attributes, "x1", 0),
          numberAttribute(attributes, "y1", 0),
          numberAttribute(attributes, "x2", 0),
          numberAttribute(attributes, "y2", 0),
        ),
      ];
  }
}

/**
 * Reads one icon into a single `Shape` (all elements merged), or `null` when the
 * icon is out of ADR-005 scope (painted stroke, `<use>`, clipping) or empty.
 */
export function loadIconShape(file: string): Shape | null {
  let source: string;
  try {
    source = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  const document = extractSvgDocument(source);
  if (document.hasIndirection || document.hasVisibleStroke) {
    return null;
  }
  const contours: Contour[] = [];
  for (const element of document.elements) {
    contours.push(...elementContours(element));
  }
  if (contours.length === 0) {
    return null;
  }
  return shapeFromContours(contours);
}
