/**
 * The icon registry.
 *
 * One entry per icon, in the order the manifest lists them. Every definition
 * lives in `./<id>.ts` and is built only from `../construct` primitives — no
 * hand-typed path data anywhere (ADR-014 §7).
 */

import type { IconDefinition } from "../construct/types";
import type { MorphPair } from "../validate";
import { close } from "./close";
import { menu } from "./menu";

/** Every pilot icon, in manifest order. */
export const ICONS: readonly IconDefinition[] = [menu, close];

/** Declared morph pairs (spec §5.1). */
export const MORPH_PAIRS: readonly MorphPair[] = [
  {
    from: "menu",
    to: "close",
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: null },
      { from: 2, to: 1 },
    ],
  },
];
