/**
 * Import safety (task card M1-10): `@fluxionkine/dom` must be importable with
 * no DOM present. This file runs in the Node environment on purpose — it is the
 * only dom test without the happy-dom docblock.
 */

import { describe, expect, it } from "vitest";

import * as dom from "../src/index";

describe("@fluxionkine/dom import safety", () => {
  it("imports without touching document or window", () => {
    expect(typeof document).toBe("undefined");
    expect(typeof window).toBe("undefined");
    expect(typeof dom.bindStyle).toBe("function");
  });
});
