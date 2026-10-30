/**
 * SVG document geometry extraction — development-only corpus harness (M2-11).
 *
 * **Not published, not imported by package sources.** This is the document-level
 * counterpart to `@fluxionkine/geometry`: geometry parses *path data*, this
 * module walks an SVG *document* and hands the path data and primitive
 * attributes over.
 *
 * No DOM (ADR-004 keeps the engine DOM-free, and the harness must run in plain
 * Node), no third-party XML parser: a small, tolerant regex scanner over tags
 * and attributes is enough for Illustrator output, and `node:test`-free.
 *
 * The scanner deliberately does not interpret CSS or inheritance — it only
 * reports the document-level facts the corpus report needs: which geometry
 * elements exist, whether a transform would have to be pre-applied, and whether
 * the icon is out of ADR-005 scope because it paints a stroke or uses `<use>` /
 * `<clipPath>`.
 */

/** Geometry elements the harness knows how to turn into a shape. */
export type GeometryElementName =
  | "path"
  | "circle"
  | "ellipse"
  | "rect"
  | "polygon"
  | "polyline"
  | "line";

export interface ExtractedElement {
  readonly name: GeometryElementName;
  /** Attribute map; values are kept verbatim (path data may span lines). */
  readonly attributes: Readonly<Record<string, string>>;
}

export interface SvgDocument {
  readonly elements: readonly ExtractedElement[];
  /** Unique element names found in the document, sorted. */
  readonly tagNames: readonly string[];
  /** Any `transform` attribute (geometry does not apply matrices — ADR-004). */
  readonly hasTransform: boolean;
  /** Any `<use>` element. */
  readonly hasUse: boolean;
  /** Any `<clipPath>` element. */
  readonly hasClipPath: boolean;
  /** Any `clip-path` attribute or CSS declaration referencing a clip. */
  readonly hasClipPathReference: boolean;
  /** Any `stroke*` attribute or CSS `stroke` declaration, whatever its value. */
  readonly hasStrokeAttribute: boolean;
  /** A stroke that actually paints (value not `none`/`transparent`/empty). */
  readonly hasVisibleStroke: boolean;
  /** Any `fill`, `fill-*`, or CSS `fill` declaration. */
  readonly hasFillAttribute: boolean;
  /** `<use>`, `<clipPath>` or a `clip-path` reference: geometry is indirect. */
  readonly hasIndirection: boolean;
}

const GEOMETRY_ELEMENTS: ReadonlySet<string> = new Set<string>([
  "path",
  "circle",
  "ellipse",
  "rect",
  "polygon",
  "polyline",
  "line",
]);

/** `<name ...>` with the body allowed to contain quoted strings. */
const TAG_PATTERN: RegExp = /<([A-Za-z][A-Za-z0-9:_.-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
/** `name="value"` or `name='value'`. */
const ATTRIBUTE_PATTERN: RegExp = /([A-Za-z_:][A-Za-z0-9:_.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const COMMENT_PATTERN: RegExp = /<!--[\s\S]*?-->/g;
const STYLE_BLOCK_PATTERN: RegExp = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
const CSS_STROKE_PATTERN: RegExp = /(?:^|[;{\s])stroke\s*:\s*([^;}]*)/gi;
const CSS_FILL_PATTERN: RegExp = /(?:^|[;{\s])fill\s*:\s*([^;}]*)/gi;
const CSS_CLIP_PATH_PATTERN: RegExp = /(?:^|[;{\s])clip-path\s*:/i;
const NUMBER_PATTERN: RegExp = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;

function isVisiblePaint(value: string | undefined): boolean {
  if (value === undefined) {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return normalized !== "" && normalized !== "none" && normalized !== "transparent";
}

function parseAttributes(body: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  ATTRIBUTE_PATTERN.lastIndex = 0;
  let match = ATTRIBUTE_PATTERN.exec(body);
  while (match !== null) {
    const name = match[1];
    const value = match[2] ?? match[3] ?? "";
    if (name !== undefined) {
      attributes[name] = value;
    }
    match = ATTRIBUTE_PATTERN.exec(body);
  }
  return attributes;
}

/** Extracts the geometry elements and document flags from an SVG source. */
export function extractSvgDocument(source: string): SvgDocument {
  const withoutComments = source.replace(COMMENT_PATTERN, "");
  let styleStroke = false;
  let styleFill = false;
  let styleClipPath = false;
  STYLE_BLOCK_PATTERN.lastIndex = 0;
  let styleBlock = STYLE_BLOCK_PATTERN.exec(withoutComments);
  while (styleBlock !== null) {
    const css = styleBlock[1] ?? "";
    CSS_STROKE_PATTERN.lastIndex = 0;
    let strokeRule = CSS_STROKE_PATTERN.exec(css);
    while (strokeRule !== null) {
      if (isVisiblePaint(strokeRule[1])) {
        styleStroke = true;
      }
      strokeRule = CSS_STROKE_PATTERN.exec(css);
    }
    CSS_FILL_PATTERN.lastIndex = 0;
    if (CSS_FILL_PATTERN.exec(css) !== null) {
      styleFill = true;
    }
    if (CSS_CLIP_PATH_PATTERN.test(css)) {
      styleClipPath = true;
    }
    styleBlock = STYLE_BLOCK_PATTERN.exec(withoutComments);
  }

  const elements: ExtractedElement[] = [];
  const tagNames = new Set<string>();
  let hasTransform = false;
  let hasUse = false;
  let hasClipPath = false;
  let hasClipPathReference = styleClipPath;
  let hasStrokeAttribute = false;
  let hasVisibleStroke = styleStroke;
  let hasFillAttribute = styleFill;

  TAG_PATTERN.lastIndex = 0;
  let tag = TAG_PATTERN.exec(withoutComments);
  while (tag !== null) {
    const name = tag[1] ?? "";
    const attributes = parseAttributes(tag[2] ?? "");
    tagNames.add(name);

    if (name === "use") {
      hasUse = true;
    }
    if (name === "clipPath" || name === "clippath") {
      hasClipPath = true;
    }
    if (attributes.transform !== undefined) {
      hasTransform = true;
    }

    for (const attributeName of Object.keys(attributes)) {
      if (attributeName === "stroke" || attributeName.startsWith("stroke-")) {
        hasStrokeAttribute = true;
      }
      if (attributeName === "fill" || attributeName.startsWith("fill-")) {
        hasFillAttribute = true;
      }
      if (attributeName === "clip-path") {
        hasClipPathReference = true;
      }
    }
    if (isVisiblePaint(attributes.stroke)) {
      hasVisibleStroke = true;
    }
    const style = attributes.style;
    if (style !== undefined) {
      CSS_STROKE_PATTERN.lastIndex = 0;
      let strokeRule = CSS_STROKE_PATTERN.exec(style);
      while (strokeRule !== null) {
        if (isVisiblePaint(strokeRule[1])) {
          hasVisibleStroke = true;
        }
        strokeRule = CSS_STROKE_PATTERN.exec(style);
      }
      if (CSS_CLIP_PATH_PATTERN.test(style)) {
        hasClipPathReference = true;
      }
    }

    if (GEOMETRY_ELEMENTS.has(name)) {
      elements.push({ name: name as GeometryElementName, attributes });
    }

    tag = TAG_PATTERN.exec(withoutComments);
  }

  return {
    elements,
    tagNames: [...tagNames].sort(),
    hasTransform,
    hasUse,
    hasClipPath,
    hasClipPathReference,
    hasStrokeAttribute,
    hasVisibleStroke,
    hasFillAttribute,
    hasIndirection: hasUse || hasClipPath || hasClipPathReference,
  };
}

/**
 * Parses an SVG `points` attribute (`"0,0 10,0 10,10"`) into coordinate pairs.
 *
 * Throws only on a non-finite number; a ragged list is truncated to whole
 * pairs, which is what a renderer would draw.
 */
export function parsePointsAttribute(value: string): [number, number][] {
  const numbers: number[] = [];
  NUMBER_PATTERN.lastIndex = 0;
  let match = NUMBER_PATTERN.exec(value);
  while (match !== null) {
    const parsed = Number(match[0]);
    if (!Number.isFinite(parsed)) {
      throw new RangeError(`point coordinate "${match[0]}" is not finite`);
    }
    numbers.push(parsed);
    match = NUMBER_PATTERN.exec(value);
  }
  const points: [number, number][] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    points.push([numbers[i] ?? 0, numbers[i + 1] ?? 0]);
  }
  return points;
}
