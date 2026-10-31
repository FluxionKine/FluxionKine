import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  platform: "neutral",
  dts: true,
  fixedExtension: false,
  // The icon package is the one published leaf: bundle its workspace
  // dependencies so an npm consumer needs nothing else from this monorepo.
  deps: {
    alwaysBundle: [/^@fluxionkine\//],
    dts: { alwaysBundle: [/^@fluxionkine\//] },
    onlyBundle: false,
  },
});
