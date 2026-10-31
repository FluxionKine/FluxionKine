/**
 * Narrow DOM helpers for the icon page.
 *
 * The playground demos build everything in HTML; this page builds a card per
 * registered icon, so it needs a terse element factory. Nothing here reaches for
 * a framework — the page is the same vanilla TypeScript as the demos.
 */

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** Create an HTML element, optionally with a class list and text content. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined && className !== "") {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

/** Create an SVG element in the SVG namespace. `className` is its class attribute. */
export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  className?: string,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NAMESPACE, tag);
  if (className !== undefined && className !== "") {
    node.setAttribute("class", className);
  }
  return node;
}

/** Set a batch of attributes. Numbers are serialized; booleans are not accepted. */
export function attrs(
  node: Element,
  values: Readonly<Record<string, string | number>>,
): void {
  for (const [name, value] of Object.entries(values)) {
    node.setAttribute(name, String(value));
  }
}
