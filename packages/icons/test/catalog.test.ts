/**
 * Catalog and set-level invariants.
 *
 * This is the file that grows with the icon set: it re-validates every icon and
 * every morph pair through the public API, so a new icon that breaks a rule
 * fails here even if nobody reruns the preview page. Warnings are allowed (the
 * review packet explains them) but errors are not.
 */

import { parsePathData } from "@fluxionkine/geometry";
import { describe, expect, it } from "vitest";

import { ICONS, MORPH_PAIRS, catalog, iconById, manifestJson, svgById } from "../src/catalog";
import { validateIcon, validateMorphPair } from "../src/validate";

interface ManifestIcon {
  readonly id: string;
  readonly variant: "outline" | "solid";
  readonly baseId?: string;
  readonly solidSameAsOutline?: boolean;
  readonly family: string;
  readonly concept: string;
  readonly author: string;
  readonly date: string;
  readonly status: string;
  readonly contours: number;
}

interface Manifest {
  readonly icons: readonly ManifestIcon[];
  readonly morphPairs: readonly {
    readonly from: string;
    readonly to: string;
    readonly rotation?: "none" | "auto";
    readonly contourMap: readonly (
      | { readonly from: number; readonly to: number }
      | { readonly from: number; readonly to: null }
      | { readonly from: null; readonly to: number }
    )[];
  }[];
}

function manifest(): Manifest {
  return JSON.parse(manifestJson()) as Manifest;
}

describe("manifest.json", () => {
  it("lists every registered icon in registry order", () => {
    expect(manifest().icons.map((icon) => icon.id)).toEqual(ICONS.map((icon) => icon.id));
  });

  it("carries the fields spec §8.2 requires", () => {
    for (const icon of manifest().icons) {
      expect(icon.id).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
      expect(icon.family.length).toBeGreaterThan(0);
      expect(icon.concept.length).toBeGreaterThan(10);
      expect(icon.author.length).toBeGreaterThan(0);
      expect(icon.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(["draft", "review", "approved"]).toContain(icon.status);
    }
  });

  it("declares the contour count the path really has", () => {
    for (const icon of manifest().icons) {
      const svg = svgById(icon.id);
      expect(svg).toBeDefined();
      const d = /d="([^"]+)"/.exec(svg ?? "")?.[1] ?? "";
      expect(parsePathData(d).contours.length, `${icon.id} contour count`).toBe(icon.contours);
    }
  });

  it("is stable across calls (no clock, no randomness)", () => {
    expect(manifestJson()).toBe(manifestJson());
  });

  it("declares solid variants that are identical to their outline instead of copying files", () => {
    const declared = manifest().icons.filter((icon) => icon.solidSameAsOutline === true);
    expect(declared.map((icon) => icon.id).sort()).toEqual(["pause", "play"]);
    for (const icon of declared) {
      expect(icon.variant).toBe("outline");
      expect(catalog().some((file) => file.path === `svg/${icon.id}-solid.svg`)).toBe(false);
    }
  });

  it("groups solid variants under their base id", () => {
    const icons = manifest().icons;
    for (const icon of icons) {
      if (icon.variant === "solid") {
        expect(icon.baseId, `${icon.id} declares a base id`).toBeDefined();
        expect(icon.id).toBe(`${icon.baseId ?? ""}-solid`);
        // The outline of the pair exists and is registered directly before it.
        const outline = icons.find((candidate) => candidate.id === icon.baseId);
        expect(outline, `${icon.id}'s outline is registered`).toBeDefined();
        expect(outline?.variant).toBe("outline");
      }
    }
    for (const icon of icons) {
      if (icon.variant !== "solid") {
        expect(icon.baseId).toBeUndefined();
      }
    }
  });
});

describe("catalog", () => {
  it("holds one SVG per icon plus the manifest, in a stable order", () => {
    const files = catalog();
    expect(files.map((file) => file.path)).toEqual([
      ...ICONS.map((icon) => `svg/${icon.id}.svg`),
      "manifest.json",
    ]);
  });

  it("resolves ids uniquely", () => {
    const ids = ICONS.map((icon) => icon.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(iconById(id)).toBeDefined();
      expect(svgById(id)).toBeDefined();
    }
    expect(iconById("no-such-icon")).toBeUndefined();
  });
});

describe("the icon set", () => {
  it("has no validation errors", () => {
    const failures = ICONS.map((icon) => validateIcon(icon)).filter((report) => !report.ok);
    const detail = failures
      .map((report) => `${report.id}: ${report.findings.filter((finding) => finding.severity === "error").map((finding) => finding.message).join("; ")}`)
      .join("\n");
    expect(detail).toBe("");
  });

  it("has zero unwaived warnings (ADR-014 §9)", () => {
    const offenders = ICONS.map((icon) => validateIcon(icon))
      .filter((report) => report.warnings > 0)
      .map((report) => `${report.id}: ${String(report.warnings)}`);
    expect(offenders).toEqual([]);
    // And the waived ones are still reported, as infos, with their reason.
    const waived = ICONS.map((icon) => validateIcon(icon)).flatMap((report) =>
      report.findings.filter((finding) => finding.waiver !== undefined),
    );
    // 18 pilot findings (16 start points + 2 pupil clearances) plus 30 from
    // Wave 1: rotated / mirrored marks inherit their start points, and two
    // geometric squeezes are documented (pencil point, refresh arc probe).
    // A rule-level waiver covers every finding of that rule on the icon, so
    // this counts findings, not waiver entries.
    expect(waived.length).toBe(48);
    for (const finding of waived) {
      expect(finding.severity).toBe("info");
      expect(finding.waiver?.reason.trim().length ?? 0).toBeGreaterThan(0);
      expect(finding.message).toContain("[waived: ");
    }
  });

  it("declares rotation only on the three rotation probes (ADR-016 A5)", () => {
    const probes = MORPH_PAIRS.filter((pair) => pair.rotation === "auto").map(
      (pair) => `${pair.from}->${pair.to}`,
    );
    expect(probes).toEqual([
      "plus->close",
      "chevron-down->chevron-up",
      "chevron-right->chevron-left",
    ]);
    for (const pair of manifest().morphPairs) {
      expect(pair.rotation, `${pair.from}->${pair.to}`).toBe(
        MORPH_PAIRS.find((candidate) => candidate.from === pair.from && candidate.to === pair.to)
          ?.rotation,
      );
    }
  });

  it("declares complete morph pairs, both sides, exactly as the registry says", () => {
    // The manifest is generated, so this is the round-trip: whatever the
    // registry holds — including the three-state links of ADR-015 — is what a
    // consumer of `manifest.json` reads back.
    expect(manifest().morphPairs).toEqual(MORPH_PAIRS);
    for (const pair of MORPH_PAIRS) {
      const from = iconById(pair.from);
      const to = iconById(pair.to);
      expect(from, `${pair.from} is registered`).toBeDefined();
      expect(to, `${pair.to} is registered`).toBeDefined();
      if (from === undefined || to === undefined) {
        continue;
      }
      const findings = validateMorphPair(pair, from, to);
      const errors = findings.filter((finding) => finding.severity === "error");
      expect(errors, `${pair.from} -> ${pair.to}`).toEqual([]);
    }
  });
});
