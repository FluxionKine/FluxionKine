/// <reference types="node" />
/**
 * Drift guard: the committed SVGs and `manifest.json` are generated files.
 *
 * Default mode (what `npm test` runs) generates everything in memory and
 * compares it byte for byte with what is on disk. Editing an SVG by hand, or
 * changing a primitive without regenerating, fails here — which is the point:
 * the construct library is the source of truth (ADR-014 §6).
 *
 * Write mode is `npm run generate -w @fluxionkine/icons`, which runs this file
 * with `FLUXIONKINE_WRITE_ICONS=1` from `vitest.generate.config.ts`. Disk I/O
 * lives here and nowhere in `src/`.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { catalog } from "../src/catalog";

const packageRoot: string = join(dirname(fileURLToPath(import.meta.url)), "..");
const writeMode: boolean = process.env["FLUXIONKINE_WRITE_ICONS"] === "1";

describe("generated files", () => {
  it("matches the catalog byte for byte", () => {
    for (const file of catalog()) {
      const target = join(packageRoot, file.path);
      if (writeMode) {
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, file.content, "utf8");
        continue;
      }
      expect(
        existsSync(target),
        `${file.path} is missing; run: npm run generate -w @fluxionkine/icons`,
      ).toBe(true);
      expect(readFileSync(target, "utf8"), `${file.path} drifted from the construct library`).toBe(
        file.content,
      );
    }
  });

  it("leaves no orphan SVG behind", () => {
    const svgDirectory = join(packageRoot, "svg");
    const expected = new Set(
      catalog()
        .filter((file) => file.path.startsWith("svg/"))
        .map((file) => file.path.slice("svg/".length)),
    );
    const onDisk = existsSync(svgDirectory) ? readdirSync(svgDirectory) : [];
    const orphans = onDisk.filter((name) => name.endsWith(".svg") && !expected.has(name));
    expect(orphans, `unregistered SVGs: ${orphans.join(", ")}`).toEqual([]);
  });

  it("names every file in kebab-case (spec §8.1)", () => {
    for (const file of catalog()) {
      const name = file.path.replace(/^svg\//, "").replace(/\.svg$/, "");
      if (file.path === "manifest.json") {
        continue;
      }
      expect(name).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
    }
  });
});
