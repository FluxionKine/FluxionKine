/// <reference types="node" />
/**
 * Opt-in corpus test (M2-11).
 *
 * Skipped unless `FLUXIONKINE_REFERENCE_CORPUS` points at the licensed corpus
 * (`references/icon300`); CI never sets it, so CI stays clean-room.
 *
 * What it proves: every in-scope SVG icon in the corpus parses through the real
 * geometry pipeline — document scan, path data / primitives, normalization and
 * fixed-count sampling — without throwing and without emitting a non-finite
 * coordinate. Icons that paint a stroke, or that use `<use>` / `<clipPath>` /
 * `clip-path` (indirect geometry), are *out of ADR-005 scope* and are reported
 * as excluded rather than failed.
 *
 * The test prints a count-only summary (files, exclusions, element counts,
 * contour counts, failures). It never prints or stores path data: the repo must
 * not receive any corpus geometry.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { extractSvgDocument, parsePointsAttribute } from "../../../tooling/corpus/extract";
import type { ExtractedElement } from "../../../tooling/corpus/extract";
import { loadCorpus } from "../../../tooling/corpus/load";
import {
  circle,
  ellipse,
  line,
  parsePathData,
  polygon,
  polyline,
  rect,
  resampleShape,
  shapeFromContours,
} from "../src/index";
import type { Shape } from "../src/index";

const corpusRoot = process.env.FLUXIONKINE_REFERENCE_CORPUS;
const corpusAvailable = typeof corpusRoot === "string" && corpusRoot.trim().length > 0;

function numberAttribute(attributes: Record<string, string>, name: string, fallback: number): number {
  const raw = attributes[name];
  if (raw === undefined) {
    return fallback;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

/** Turns one extracted document element into a shape through the public API. */
function elementToShape(element: ExtractedElement): Shape | null {
  const attributes = element.attributes as Record<string, string>;
  switch (element.name) {
    case "path": {
      const d = attributes.d;
      return d === undefined || d.trim().length === 0 ? null : parsePathData(d);
    }
    case "circle":
      return shapeFromContours([
        circle(
          numberAttribute(attributes, "cx", 0),
          numberAttribute(attributes, "cy", 0),
          numberAttribute(attributes, "r", 0),
        ),
      ]);
    case "ellipse":
      return shapeFromContours([
        ellipse(
          numberAttribute(attributes, "cx", 0),
          numberAttribute(attributes, "cy", 0),
          numberAttribute(attributes, "rx", 0),
          numberAttribute(attributes, "ry", 0),
        ),
      ]);
    case "rect": {
      const rx = attributes.rx === undefined ? undefined : numberAttribute(attributes, "rx", 0);
      const ry = attributes.ry === undefined ? undefined : numberAttribute(attributes, "ry", 0);
      return shapeFromContours([
        rect(
          numberAttribute(attributes, "x", 0),
          numberAttribute(attributes, "y", 0),
          numberAttribute(attributes, "width", 0),
          numberAttribute(attributes, "height", 0),
          rx ?? ry ?? 0,
          ry ?? rx ?? 0,
        ),
      ]);
    }
    case "polygon":
      return shapeFromContours([polygon(parsePointsAttribute(attributes.points ?? ""))]);
    case "polyline":
      return shapeFromContours([polyline(parsePointsAttribute(attributes.points ?? ""))]);
    case "line":
      return shapeFromContours([
        line(
          numberAttribute(attributes, "x1", 0),
          numberAttribute(attributes, "y1", 0),
          numberAttribute(attributes, "x2", 0),
          numberAttribute(attributes, "y2", 0),
        ),
      ]);
  }
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  return String(error);
}

function readSource(file: string): string | null {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

describe.skipIf(!corpusAvailable)("reference corpus (opt-in, M2-11)", () => {
  it("parses every in-scope icon without throwing", () => {
    const corpus = loadCorpus(corpusRoot ?? "");
    const excluded = { stroke: 0, indirect: 0, unreadable: 0 };
    const failures: string[] = [];
    const elementCounts: Record<string, number> = {};
    const allElementCounts: Record<string, number> = {};

    let parsedFiles = 0;
    let contours = 0;
    let degenerateContours = 0;
    let unclosedContours = 0;
    let sampledContours = 0;
    let sampledPoints = 0;

    for (const icon of corpus.icons) {
      const source = readSource(icon.file);
      if (source === null) {
        excluded.unreadable += 1;
        failures.push(`${icon.id}: unreadable file`);
        continue;
      }

      const document = extractSvgDocument(source);
      for (const element of document.elements) {
        allElementCounts[element.name] = (allElementCounts[element.name] ?? 0) + 1;
      }

      // Out of ADR-005 scope: indirect geometry and painted strokes.
      if (document.hasIndirection) {
        excluded.indirect += 1;
        continue;
      }
      if (document.hasVisibleStroke) {
        excluded.stroke += 1;
        continue;
      }

      parsedFiles += 1;

      for (const element of document.elements) {
        elementCounts[element.name] = (elementCounts[element.name] ?? 0) + 1;
        try {
          const shape = elementToShape(element);
          if (shape === null) {
            continue;
          }
          contours += shape.contours.length;
          for (const contour of shape.contours) {
            if (contour.degenerate) {
              degenerateContours += 1;
            }
            if (!contour.closed) {
              unclosedContours += 1;
            }
          }
          const samples = resampleShape(shape, { samples: 32 });
          sampledContours += samples.length;
          for (const sample of samples) {
            sampledPoints += sample.points.length / 2;
            if (sample.points.some((value) => !Number.isFinite(value))) {
              failures.push(`${icon.id}: non-finite sample in ${element.name}`);
            }
          }
        } catch (error) {
          failures.push(`${icon.id}: ${element.name}: ${describeError(error)}`);
        }
      }
    }

    const summary = {
      files: corpus.icons.length,
      manifestCount: corpus.manifestCount,
      parsedFiles,
      excluded,
      failures: failures.length,
      elementCounts,
      allElementCounts,
      contours,
      degenerateContours,
      unclosedContours,
      sampledContours,
      sampledPoints,
    };
    // Count-only summary; the owner turns this into docs/reports/corpus-parse.md.
    console.log("corpus-summary", JSON.stringify(summary, null, 2));

    // The manifest's own element counts must equal what the scanner found: this
    // is the cross-check that the regex extractor is not dropping elements.
    if (corpus.manifestPathCount !== null) {
      expect(allElementCounts.path ?? 0).toBe(corpus.manifestPathCount);
    }
    if (corpus.manifestPrimitiveCount !== null) {
      const primitiveTotal = ["circle", "ellipse", "rect", "polygon", "polyline", "line"].reduce(
        (sum, name) => sum + (allElementCounts[name] ?? 0),
        0,
      );
      expect(primitiveTotal).toBe(corpus.manifestPrimitiveCount);
    }

    // Every file is either parsed or excluded on purpose; nothing is skipped.
    expect(parsedFiles + excluded.stroke + excluded.indirect).toBe(corpus.icons.length);
    // The acceptance target from the task breakdown (owner-measured).
    expect(corpus.icons.length).toBe(6953);
    if (corpus.manifestCount !== null) {
      expect(corpus.manifestCount).toBe(corpus.icons.length);
    }
    // No out-of-scope failure reasons: the corpus is pure M/L/H/V/C/S/Z + primitives.
    expect(failures).toEqual([]);
    expect(sampledContours).toBeGreaterThan(0);
    expect(contours).toBeGreaterThanOrEqual(parsedFiles);
  }, 300_000);

  it("reports the document-level counts the corpus report needs", () => {
    const corpus = loadCorpus(corpusRoot ?? "");
    const flags = {
      withGroupElement: 0,
      withoutGroupElement: 0,
      rawStrokeMention: 0,
      strokeAttribute: 0,
      visibleStroke: 0,
      rawClipMention: 0,
      useElement: 0,
      clipPathElement: 0,
      clipPathReference: 0,
      indirect: 0,
      transform: 0,
    };
    let allContours = 0;
    let allDegenerate = 0;
    let allUnclosed = 0;
    let degenerateFiles = 0;
    let wholeDegenerateElements = 0;
    let wholeDegenerateFiles = 0;
    let unclosedFiles = 0;
    let parseFailures = 0;
    const degenerateByElement: Record<string, number> = {};

    for (const icon of corpus.icons) {
      const source = readSource(icon.file);
      if (source === null) {
        continue;
      }
      const document = extractSvgDocument(source);

      if (document.tagNames.includes("g")) {
        flags.withGroupElement += 1;
      } else {
        flags.withoutGroupElement += 1;
      }
      if (source.includes("stroke")) {
        flags.rawStrokeMention += 1;
      }
      if (document.hasStrokeAttribute) {
        flags.strokeAttribute += 1;
      }
      if (document.hasVisibleStroke) {
        flags.visibleStroke += 1;
      }
      if (source.includes("clip")) {
        flags.rawClipMention += 1;
      }
      if (document.hasUse) {
        flags.useElement += 1;
      }
      if (document.hasClipPath) {
        flags.clipPathElement += 1;
      }
      if (document.hasClipPathReference) {
        flags.clipPathReference += 1;
      }
      if (document.hasIndirection) {
        flags.indirect += 1;
      }
      if (document.hasTransform) {
        flags.transform += 1;
      }

      // Parse *every* file here (out of scope or not) so the numbers the task
      // cards quote (degenerate sub-paths, unclosed sub-paths) can be checked.
      let fileDegenerate = 0;
      let fileWholeDegenerate = 0;
      let fileUnclosed = 0;
      for (const element of document.elements) {
        try {
          const shape = elementToShape(element);
          if (shape === null) {
            continue;
          }
          allContours += shape.contours.length;
          if (shape.contours.length > 0 && shape.contours.every((contour) => contour.degenerate)) {
            fileWholeDegenerate += 1;
            wholeDegenerateElements += 1;
          }
          for (const contour of shape.contours) {
            if (contour.degenerate) {
              allDegenerate += 1;
              fileDegenerate += 1;
              degenerateByElement[element.name] = (degenerateByElement[element.name] ?? 0) + 1;
            }
            if (!contour.closed) {
              allUnclosed += 1;
              fileUnclosed += 1;
            }
          }
        } catch {
          parseFailures += 1;
        }
      }
      if (fileDegenerate > 0) {
        degenerateFiles += 1;
      }
      if (fileWholeDegenerate > 0) {
        wholeDegenerateFiles += 1;
      }
      if (fileUnclosed > 0) {
        unclosedFiles += 1;
      }
    }

    console.log(
      "corpus-flags",
      JSON.stringify(
        {
          flags,
          allContours,
          allDegenerate,
          allUnclosed,
          degenerateFiles,
          wholeDegenerateElements,
          wholeDegenerateFiles,
          unclosedFiles,
          degenerateByElement,
          parseFailures,
        },
        null,
        2,
      ),
    );

    expect(flags.withGroupElement + flags.withoutGroupElement).toBe(corpus.icons.length);
    expect(parseFailures).toBe(0);
  }, 300_000);
});
