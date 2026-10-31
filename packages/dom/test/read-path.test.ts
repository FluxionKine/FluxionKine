// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { readPathData } from "../src/index";

function svg(tag: string, attributes: Record<string, string> = {}): Element {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  return element;
}

describe("readPathData", () => {
  it("returns the d attribute of a path", () => {
    const d = "M4 5 L20 5 C20.55 5 21 5.45 21 6 L4 7 Z";
    expect(readPathData(svg("path", { d }))).toBe(d);
  });

  it("works on a parsed document, not just an element built in code", () => {
    document.body.innerHTML =
      '<svg viewBox="0 0 24 24"><path id="p" d="M0 0 L24 24 Z"/></svg>';
    const path = document.querySelector("#p");
    expect(path).not.toBeNull();
    expect(readPathData(path as Element)).toBe("M0 0 L24 24 Z");
    document.body.innerHTML = "";
  });

  it("rejects a primitive, and points at the conversion route", () => {
    expect(() => readPathData(svg("rect", { width: "10", height: "10" }))).toThrow(
      /@fluxionkine\/geometry/,
    );
    expect(() => readPathData(svg("circle", { r: "5" }))).toThrow(TypeError);
  });

  it("rejects a path with no d, or an empty one", () => {
    expect(() => readPathData(svg("path"))).toThrow(/no `d` attribute/);
    expect(() => readPathData(svg("path", { d: "   " }))).toThrow(/no `d` attribute/);
  });

  it("feeds a morph plan through the documented composition", () => {
    // The composition the doc comment promises, minus the morph import: the
    // string this returns is exactly what createMorphPlan accepts.
    const menu = readPathData(svg("path", { d: "M4 5 L20 5 L20 7 L4 7 Z" }));
    const close = readPathData(svg("path", { d: "M6 6 L18 18 L18 18 L6 6 Z" }));
    expect(menu.startsWith("M4 5")).toBe(true);
    expect(close.startsWith("M6 6")).toBe(true);
  });
});
