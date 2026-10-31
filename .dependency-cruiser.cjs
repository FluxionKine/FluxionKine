/**
 * Package boundary rules — see docs/adr/004-package-boundaries.md and
 * docs/adr/014-icon-set.md
 *
 *   geometry → (nothing)      core → (nothing)
 *   morph    → geometry, core dom  → core
 *   icons    → geometry, morph
 */
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "core-depends-on-nothing",
      comment: "core is the leaf of the engine: no other workspace package.",
      severity: "error",
      from: { path: "^packages/core/" },
      to: { path: "^packages/(?!core/)" },
    },
    {
      name: "geometry-depends-on-nothing",
      comment: "geometry is pure math: no core, no morph, no dom.",
      severity: "error",
      from: { path: "^packages/geometry/" },
      to: { path: "^packages/(?!geometry/)" },
    },
    {
      name: "morph-allowed-deps",
      comment: "morph may use geometry and core only.",
      severity: "error",
      from: { path: "^packages/morph/" },
      to: { path: "^packages/(?!morph/|geometry/|core/)" },
    },
    {
      name: "dom-allowed-deps",
      comment: "dom may use core only (dom does NOT depend on morph).",
      severity: "error",
      from: { path: "^packages/dom/" },
      to: { path: "^packages/(?!dom/|core/)" },
    },
    {
      name: "icons-allowed-deps",
      comment:
        "icons may use geometry and morph only: it is a leaf, not an engine package (ADR-014 §6).",
      severity: "error",
      from: { path: "^packages/icons/" },
      to: { path: "^packages/(?!icons/|geometry/|morph/)" },
    },
    {
      name: "engine-does-not-depend-on-icons",
      comment:
        "core / geometry / morph / dom never import the icon set; only apps/ may (ADR-014 §6).",
      severity: "error",
      from: { path: "^packages/(core|geometry|morph|dom)/" },
      to: { path: "^packages/icons/" },
    },
    {
      name: "no-runtime-third-party",
      comment: "v0.1 packages ship with zero third-party runtime dependencies.",
      severity: "error",
      from: { path: "^packages/[^/]+/src/" },
      to: { dependencyTypes: ["npm", "npm-dev", "npm-optional", "npm-peer", "npm-no-pkg", "npm-unknown"] },
    },
    {
      name: "no-node-builtins-in-src",
      comment: "Engine code must run in browsers, workers, Node and Bun alike.",
      severity: "error",
      from: { path: "^packages/[^/]+/src/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "src-does-not-import-tests",
      severity: "error",
      from: { path: "^packages/[^/]+/src/" },
      to: { path: "^packages/[^/]+/test/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(dist|node_modules)/" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "types", "default"],
      extensions: [".ts", ".js"],
    },
  },
};
