/// <reference types="node" />
/**
 * Corpus loading — development-only harness (M2-11).
 *
 * **Not published, not imported by package sources.** Reads
 * `references/icon300/manifest.json` (id, category, counts per icon) and maps
 * every entry to its SVG file. The corpus itself is licensed, local-only
 * material: this module returns file paths, never geometry, and nothing derived
 * from it may be written into the repository.
 *
 * `manifest.json` is optional: when it is missing (or unreadable) the loader
 * walks `svg/<category>/*.svg` instead, so the harness still runs on a partial
 * checkout.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** One icon of the corpus, resolved to a file on disk. */
export interface CorpusIcon {
  /** Manifest id, e.g. `"animals/1"`. */
  readonly id: string;
  readonly category: string;
  /** Absolute path to the SVG file. */
  readonly file: string;
  /** Manifest viewBox, when present. */
  readonly viewBox: string | null;
}

export interface Corpus {
  /** Corpus root the caller passed in. */
  readonly root: string;
  readonly icons: readonly CorpusIcon[];
  /** `count` from the manifest, or `null` when there was no manifest. */
  readonly manifestCount: number | null;
  /** `true` when `manifest.json` was read successfully. */
  readonly hasManifest: boolean;
  /** Sum of the manifest's per-icon `paths` counts (cross-check for the scanner). */
  readonly manifestPathCount: number | null;
  /** Sum of the manifest's per-icon `primitives` counts. */
  readonly manifestPrimitiveCount: number | null;
}

interface ManifestEntry {
  readonly id?: unknown;
  readonly category?: unknown;
  readonly viewBox?: unknown;
  readonly paths?: unknown;
  readonly primitives?: unknown;
}

interface ManifestFile {
  readonly count?: unknown;
  readonly icons?: unknown;
}

function readManifest(root: string): ManifestFile | null {
  try {
    // The shipped manifest is UTF-8 with a BOM; JSON.parse rejects that.
    const raw = readFileSync(join(root, "manifest.json"), "utf8").replace(/^\uFEFF/, "");
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      return parsed as ManifestFile;
    }
    return null;
  } catch {
    return null;
  }
}

function iconsFromManifest(root: string, manifest: ManifestFile): CorpusIcon[] {
  const entries = Array.isArray(manifest.icons) ? (manifest.icons as ManifestEntry[]) : [];
  const svgRoot = join(root, "svg");
  const icons: CorpusIcon[] = [];
  for (const entry of entries) {
    if (typeof entry.id !== "string" || typeof entry.category !== "string") {
      continue;
    }
    const [, fileStem] = entry.id.split("/");
    if (fileStem === undefined) {
      continue;
    }
    icons.push({
      id: entry.id,
      category: entry.category,
      file: join(svgRoot, entry.category, `${fileStem}.svg`),
      viewBox: typeof entry.viewBox === "string" ? entry.viewBox : null,
    });
  }
  return icons;
}

function iconsFromDirectory(root: string): CorpusIcon[] {
  const svgRoot = join(root, "svg");
  const icons: CorpusIcon[] = [];
  let categories: string[] = [];
  try {
    categories = readdirSync(svgRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    return icons;
  }
  for (const category of categories) {
    const directory = join(svgRoot, category);
    let files: string[] = [];
    try {
      files = readdirSync(directory).filter((name) => name.toLowerCase().endsWith(".svg")).sort();
    } catch {
      continue;
    }
    for (const name of files) {
      const stem = name.slice(0, name.length - 4);
      icons.push({ id: `${category}/${stem}`, category, file: join(directory, name), viewBox: null });
    }
  }
  return icons;
}

/**
 * Loads the corpus index from a root directory (`references/icon300`).
 *
 * The manifest is preferred because it pins the icon list and viewBoxes; the
 * directory walk is the fallback. Both are deterministic (sorted).
 */
export function loadCorpus(root: string): Corpus {
  const manifest = readManifest(root);
  if (manifest !== null) {
    const icons = iconsFromManifest(root, manifest);
    if (icons.length > 0) {
      const entries = Array.isArray(manifest.icons) ? (manifest.icons as ManifestEntry[]) : [];
      let pathCount = 0;
      let primitiveCount = 0;
      for (const entry of entries) {
        if (typeof entry.paths === "number") {
          pathCount += entry.paths;
        }
        if (typeof entry.primitives === "number") {
          primitiveCount += entry.primitives;
        }
      }
      return {
        root,
        icons,
        manifestCount: typeof manifest.count === "number" ? manifest.count : null,
        hasManifest: true,
        manifestPathCount: pathCount,
        manifestPrimitiveCount: primitiveCount,
      };
    }
  }
  return {
    root,
    icons: iconsFromDirectory(root),
    manifestCount: null,
    hasManifest: false,
    manifestPathCount: null,
    manifestPrimitiveCount: null,
  };
}
