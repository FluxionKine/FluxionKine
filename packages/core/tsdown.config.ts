import { defineConfig } from "tsdown";

export default defineConfig({
  // Two entries: the base engine, and the optional colour subsystem. Colour
  // parsing (148 named colours, hsl, oklch) is bulk that many consumers never
  // need, so it ships on its own subpath — see ADR-012.
  entry: {
    index: "src/index.ts",
    color: "src/plans/color.ts",
  },
  format: "esm",
  platform: "neutral",
  dts: true,
  fixedExtension: false,
});
