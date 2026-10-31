/**
 * `@fluxionkine/icons` — the icon set (ADR-014).
 *
 * Three layers, all pure:
 *
 * - `construct/` turns parameters into contours (no fs, no DOM, no clock);
 * - `write.ts` serializes a shape to the one canonical `d` / SVG form;
 * - `validate.ts` checks a definition against the 16 rules of ADR-014 §8.
 *
 * `catalog.ts` adds the generated files as strings, so a caller can compare what
 * is committed, or render the preview page, without touching the filesystem.
 */

export * from "./construct/index";
export * from "./write";
export * from "./validate";
export * from "./catalog";
