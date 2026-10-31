/// <reference types="node" />
/**
 * Migration guard for the two icons that predate this package.
 *
 * `menu.svg` and `close.svg` were produced by the retired
 * `tooling/icons/generate-demo-icons.mjs`. The migration had to reproduce them
 * byte for byte, and that promise is pinned here rather than only in the drift
 * test: the drift test compares against whatever is committed, while this one
 * compares against the digests the old generator produced. Regenerating both
 * files and committing the result cannot quietly change them.
 */

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { svgById } from "../src/catalog";

/**
 * SHA-256 of the two files as they stood at commit `2be212d`
 * (`apps/playground/src/icons/menu.svg` and `close.svg`). Verified equal at
 * migration time, 2026-10-31.
 */
const MIGRATED_DIGESTS: Readonly<Record<string, string>> = {
  menu: "fd2b66c060d247ad08e4ed2b325a0928c0f3b4e38048ad684713e34c0211614a",
  close: "5be8bfb62c85ad973c02e30fb338bbb0d2e6da316eddccddebb534341600af96",
};

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

describe("menu and close", () => {
  it("regenerate the exact bytes of the retired generator", () => {
    for (const [id, digest] of Object.entries(MIGRATED_DIGESTS)) {
      const svg = svgById(id);
      expect(svg, `${id} is missing from the registry`).toBeDefined();
      expect(sha256(svg ?? "")).toBe(digest);
    }
  });
});
