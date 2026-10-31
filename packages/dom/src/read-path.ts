/**
 * `readPathData` — take the geometry out of a live SVG `<path>` (task card:
 * v0.2 item 4, "morph input convenience").
 *
 * Why this lives in `@fluxionkine/dom` and not in `@fluxionkine/morph`: morph
 * must not reference DOM types at all (ADR-004), and the whole point of the
 * package boundary is that a non-DOM runtime can use it. So the DOM-aware half
 * of the convenience lives here, and the user composes:
 *
 * ```ts
 * import { readPathData } from "@fluxionkine/dom";
 * import { createMorphPlan } from "@fluxionkine/morph";
 *
 * const plan = createMorphPlan(readPathData(menuPath), readPathData(closePath));
 * ```
 *
 * Only `<path>` carries path data. Primitives (`<rect>`, `<circle>`, …) would
 * have to be converted with `@fluxionkine/geometry`'s primitives, which this
 * package intentionally does not depend on — the error below says so.
 */

/**
 * Return the `d` attribute of an SVG `<path>`.
 *
 * @throws TypeError when the element is not a path, has no `d`, or carries an
 *   empty `d` — all three are programming errors, not data errors.
 */
export function readPathData(element: Element): string {
  const tag = element.tagName.toLowerCase();
  if (tag !== "path") {
    throw new TypeError(
      `readPathData expects an SVG <path>; received <${tag}>. ` +
        "Convert primitives with @fluxionkine/geometry first.",
    );
  }
  const d = element.getAttribute("d");
  if (d === null || d.trim() === "") {
    throw new TypeError("readPathData: the <path> has no `d` attribute to read");
  }
  return d;
}
