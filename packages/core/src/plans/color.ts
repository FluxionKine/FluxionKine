/**
 * Colour subsystem — entry point `@fluxionkine/core/color` (ADR-001, ADR-002,
 * ADR-012).
 *
 * Accepted input (v0.2):
 * - `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`
 * - the 148 CSS named colours, case-insensitive (`rebeccapurple`, `tomato`, …)
 * - `rgb()` / `rgba()` with numbers (comma or space separated, `/` before alpha)
 * - `hsl()` / `hsla()` with `deg`/`grad`/`rad`/`turn` hues and `%` S/L
 * - `oklch()` / `oklab()` (CSS Color 4), converted to gamma-encoded sRGB
 *
 * Anything else — unknown names, `lab()`, `hwb()`, `color()`, percentages in
 * `rgb()` — throws a typed `MotionParameterError`. `transparent` is not one of
 * the 148 named colours and is not accepted.
 *
 * Interpolation is linear in **gamma-encoded sRGB** — the channels exactly as
 * written, with no linear-light conversion — plus linear alpha. Out-of-range
 * progress (ADR-002) is extrapolated and then clamped; colour-space conversions
 * clamp out-of-gamut results at conversion time instead of throwing. Output is
 * `rgba(r, g, b, a)` with integer channels and alpha at three decimals,
 * deterministic for a given pair of colours.
 *
 * This module is a self-contained subpath entry: it must not import the base
 * entry (ADR-012). It shares only `MotionPlan` (type) and the error class.
 */

import type { MotionPlan } from "../types";
import { MotionParameterError } from "../internal/errors";

/** Parsed colour: gamma-encoded sRGB channels and alpha, all in 0..255. */
export type ColorChannels = readonly [number, number, number, number];

const HEX = /^#([\da-f]{3,8})$/;
const FUNC = /^([a-z]+)\(([^)]*)\)$/;
const COMPONENT = /^(-?[\d.]+)(%|deg|grad|rad|turn)?$/;

/**
 * All 148 CSS named colours as `name=hex`, comma separated and starting with a
 * comma so `namedColor` can match on entry boundaries. One string keeps the
 * table out of the module graph and costs one literal in the bundle.
 */
const NAMED =
  ",aliceblue=f0f8ff,antiquewhite=faebd7,aqua=00ffff,aquamarine=7fffd4,azure=f0ffff,beige=f5f5dc,bisque=ffe4c4" +
  ",black=000000,blanchedalmond=ffebcd,blue=0000ff,blueviolet=8a2be2,brown=a52a2a,burlywood=deb887" +
  ",cadetblue=5f9ea0,chartreuse=7fff00,chocolate=d2691e,coral=ff7f50,cornflowerblue=6495ed,cornsilk=fff8dc" +
  ",crimson=dc143c,cyan=00ffff,darkblue=00008b,darkcyan=008b8b,darkgoldenrod=b8860b,darkgray=a9a9a9" +
  ",darkgreen=006400,darkgrey=a9a9a9,darkkhaki=bdb76b,darkmagenta=8b008b,darkolivegreen=556b2f,darkorange=ff8c00" +
  ",darkorchid=9932cc,darkred=8b0000,darksalmon=e9967a,darkseagreen=8fbc8f,darkslateblue=483d8b" +
  ",darkslategray=2f4f4f,darkslategrey=2f4f4f,darkturquoise=00ced1,darkviolet=9400d3,deeppink=ff1493" +
  ",deepskyblue=00bfff,dimgray=696969,dimgrey=696969,dodgerblue=1e90ff,firebrick=b22222,floralwhite=fffaf0" +
  ",forestgreen=228b22,fuchsia=ff00ff,gainsboro=dcdcdc,ghostwhite=f8f8ff,gold=ffd700,goldenrod=daa520,gray=808080" +
  ",green=008000,greenyellow=adff2f,grey=808080,honeydew=f0fff0,hotpink=ff69b4,indianred=cd5c5c,indigo=4b0082" +
  ",ivory=fffff0,khaki=f0e68c,lavender=e6e6fa,lavenderblush=fff0f5,lawngreen=7cfc00,lemonchiffon=fffacd" +
  ",lightblue=add8e6,lightcoral=f08080,lightcyan=e0ffff,lightgoldenrodyellow=fafad2,lightgray=d3d3d3" +
  ",lightgreen=90ee90,lightgrey=d3d3d3,lightpink=ffb6c1,lightsalmon=ffa07a,lightseagreen=20b2aa" +
  ",lightskyblue=87cefa,lightslategray=778899,lightslategrey=778899,lightsteelblue=b0c4de,lightyellow=ffffe0" +
  ",lime=00ff00,limegreen=32cd32,linen=faf0e6,magenta=ff00ff,maroon=800000,mediumaquamarine=66cdaa" +
  ",mediumblue=0000cd,mediumorchid=ba55d3,mediumpurple=9370db,mediumseagreen=3cb371,mediumslateblue=7b68ee" +
  ",mediumspringgreen=00fa9a,mediumturquoise=48d1cc,mediumvioletred=c71585,midnightblue=191970,mintcream=f5fffa" +
  ",mistyrose=ffe4e1,moccasin=ffe4b5,navajowhite=ffdead,navy=000080,oldlace=fdf5e6,olive=808000,olivedrab=6b8e23" +
  ",orange=ffa500,orangered=ff4500,orchid=da70d6,palegoldenrod=eee8aa,palegreen=98fb98,paleturquoise=afeeee" +
  ",palevioletred=db7093,papayawhip=ffefd5,peachpuff=ffdab9,peru=cd853f,pink=ffc0cb,plum=dda0dd,powderblue=b0e0e6" +
  ",purple=800080,rebeccapurple=663399,red=ff0000,rosybrown=bc8f8f,royalblue=4169e1,saddlebrown=8b4513" +
  ",salmon=fa8072,sandybrown=f4a460,seagreen=2e8b57,seashell=fff5ee,sienna=a0522d,silver=c0c0c0,skyblue=87ceeb" +
  ",slateblue=6a5acd,slategray=708090,slategrey=708090,snow=fffafa,springgreen=00ff7f,steelblue=4682b4,tan=d2b48c" +
  ",teal=008080,thistle=d8bfd8,tomato=ff6347,turquoise=40e0d0,violet=ee82ee,wheat=f5deb3,white=ffffff" +
  ",whitesmoke=f5f5f5,yellow=ffff00,yellowgreen=9acd32";

/** Hex of a named colour, or undefined. Matches whole entries only. */
function namedColor(name: string): string | undefined {
  const index = NAMED.indexOf(",".concat(name, "="));
  return index < 0 ? undefined : NAMED.slice(index + name.length + 2, index + name.length + 8);
}

/** Expand 3/4-digit shorthand and unpack 6/8 digits; undefined when malformed. */
function parseHex(digits: string): ColorChannels | undefined {
  let text = digits;
  if (text.length < 6) {
    // Each digit expands to a byte (f -> ff).
    text = text.replace(/./g, "$&$&");
  }
  if (text.length !== 6 && text.length !== 8) {
    return undefined;
  }
  const packed = parseInt(text, 16);
  return text.length === 6
    ? [(packed >> 16) & 255, (packed >> 8) & 255, packed & 255, 255]
    : [(packed >>> 24) & 255, (packed >>> 16) & 255, (packed >>> 8) & 255, packed & 255];
}

/** One numeric component with an optional CSS unit suffix. */
interface Component {
  value: number;
  unit: string;
}

/** Split a function body into components; undefined on any malformed part. */
function splitComponents(body: string): Component[] | undefined {
  const parts = body.split(/[\s,/]+/);
  const parsed: Component[] = [];
  for (const part of parts) {
    const match = COMPONENT.exec(part);
    if (match === null) {
      return undefined;
    }
    parsed.push({ value: Number(match[1]), unit: match[2] ?? "" });
  }
  return parsed;
}

/** Exactly three components plus an optional alpha, or undefined. */
function triple(
  body: string,
): [Component, Component, Component, Component | undefined] | undefined {
  const parts = splitComponents(body);
  if (parts === undefined || (parts.length !== 3 && parts.length !== 4)) {
    return undefined;
  }
  const [first, second, third, alpha] = parts;
  if (first === undefined || second === undefined || third === undefined) {
    return undefined;
  }
  return [first, second, third, alpha];
}

/** Alpha component in the internal 0..255 space; defaults to opaque. */
function alphaOf(part: Component | undefined): number {
  if (part === undefined) {
    return 255;
  }
  return (part.unit === "%" ? part.value / 100 : part.value) * 255;
}

/** Hue in degrees from `deg` (default), `grad`, `rad` or `turn`. */
function angleOf(component: Component): number {
  switch (component.unit) {
    case "rad":
      return (component.value * 180) / Math.PI;
    case "grad":
      return component.value * 0.9;
    case "turn":
      return component.value * 360;
    default:
      return component.value;
  }
}

/** `rgb()` / `rgba()`: three numbers, optional alpha (number or percentage). */
function rgbChannels(body: string): ColorChannels | undefined {
  const parts = triple(body);
  if (parts === undefined) {
    return undefined;
  }
  const [red, green, blue, alpha] = parts;
  if (red.unit !== "" || green.unit !== "" || blue.unit !== "") {
    return undefined;
  }
  if (alpha !== undefined && alpha.unit !== "" && alpha.unit !== "%") {
    return undefined;
  }
  return [red.value, green.value, blue.value, alphaOf(alpha)];
}

/** `hsl()` / `hsla()`: hue + `%` saturation + `%` lightness, optional alpha. */
function hslChannels(body: string): ColorChannels | undefined {
  const parts = triple(body);
  if (parts === undefined) {
    return undefined;
  }
  const [hue, saturation, lightness, alpha] = parts;
  if (saturation.unit !== "%" || lightness.unit !== "%" || hue.unit === "%") {
    return undefined;
  }
  const [red, green, blue] = hslToSrgb(angleOf(hue), saturation.value / 100, lightness.value / 100);
  return [red, green, blue, alphaOf(alpha)];
}

/**
 * `oklch()` (polar: chroma + hue) and `oklab()` (cartesian a, b).
 *
 * Percentages follow CSS Color 4: 100% lightness = 1, 100% chroma / a / b = 0.4.
 */
function oklabFunction(body: string, polar: boolean): ColorChannels | undefined {
  const parts = triple(body);
  if (parts === undefined) {
    return undefined;
  }
  const [lightness, second, third, alpha] = parts;
  const level = lightness.unit === "%" ? lightness.value / 100 : lightness.value;
  let a: number;
  let b: number;

  if (polar) {
    if (third.unit === "%" || (second.unit !== "" && second.unit !== "%")) {
      return undefined;
    }
    const chroma = second.unit === "%" ? second.value * 0.004 : second.value;
    const radians = (angleOf(third) * Math.PI) / 180;
    a = chroma * Math.cos(radians);
    b = chroma * Math.sin(radians);
  } else {
    if (
      (second.unit !== "" && second.unit !== "%") ||
      (third.unit !== "" && third.unit !== "%")
    ) {
      return undefined;
    }
    a = second.unit === "%" ? second.value * 0.004 : second.value;
    b = third.unit === "%" ? third.value * 0.004 : third.value;
  }

  const [red, green, blue] = oklabToSrgb(level, a, b);
  return [red, green, blue, alphaOf(alpha)];
}

/** CSS HSL -> gamma-encoded sRGB in 0..255. Hue may be any angle. */
function hslToSrgb(hue: number, saturation: number, lightness: number): [number, number, number] {
  const amount = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number): number => {
    const k = (offset + hue / 30) % 12;
    return 255 * (lightness - amount * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}

/** Linear-light sRGB transfer function (CSS Color 4). */
function gamma(value: number): number {
  return value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
}

const clamp01 = (value: number): number => (value > 1 ? 1 : value < 0 ? 0 : value);

/**
 * OKLab -> gamma-encoded sRGB in 0..255 (Björn Ottosson's matrices, CSS Color 4).
 * Out-of-gamut results are clamped per channel, never thrown.
 */
function oklabToSrgb(lightness: number, a: number, b: number): [number, number, number] {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    255 * clamp01(gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    255 * clamp01(gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    255 * clamp01(gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ];
}

/**
 * Parse one colour into gamma-encoded sRGB channels and alpha (all 0..255).
 *
 * Throws `MotionParameterError` for anything outside the accepted set. Values
 * outside the channel ranges are legal CSS and are clamped when sampled.
 */
export function parseColor(input: string): ColorChannels {
  const text = input.trim().toLowerCase();

  if (text[0] === "#") {
    const match = HEX.exec(text);
    const channels = match === null ? undefined : parseHex(match[1] as string);
    if (channels !== undefined) {
      return channels;
    }
  } else {
    const named = namedColor(text);
    if (named !== undefined) {
      return parseHex(named) as ColorChannels;
    }

    const call = FUNC.exec(text);
    if (call !== null) {
      const body = call[2] as string;
      let channels: ColorChannels | undefined;
      switch (call[1]) {
        case "rgb":
        case "rgba":
          channels = rgbChannels(body);
          break;
        case "hsl":
        case "hsla":
          channels = hslChannels(body);
          break;
        case "oklch":
          channels = oklabFunction(body, true);
          break;
        case "oklab":
          channels = oklabFunction(body, false);
          break;
        default:
          channels = undefined;
      }
      if (channels !== undefined) {
        return channels;
      }
    }
  }

  throw new MotionParameterError(`Unsupported color "${input}"`);
}

const clamp255 = (value: number): number => (value > 255 ? 255 : value < 0 ? 0 : value);
const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/**
 * Create a plan that interpolates between two CSS colours.
 *
 * Interpolation is linear in **gamma-encoded sRGB** (channels as written, no
 * linearization) plus alpha, per task card M3-05. Progress outside [0, 1] is
 * extrapolated and then clamped (ADR-002).
 */
export function createColorPlan(from: string, to: string): MotionPlan<string> {
  const start = parseColor(from);
  const end = parseColor(to);

  return {
    sample: (t: number): string => {
      const channels = start.map((value, index) =>
        clamp255(value * (1 - t) + (end[index] as number) * t),
      );
      return `rgba(${Math.round(channels[0] as number)}, ${Math.round(
        channels[1] as number,
      )}, ${Math.round(channels[2] as number)}, ${round3((channels[3] as number) / 255)})`;
    },
  };
}
