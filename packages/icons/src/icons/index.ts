/**
 * The icon registry.
 *
 * One entry per icon, in the order the manifest lists them (the pilot set of
 * ADR-014). Every definition lives in `./<id>.ts` and is built only from
 * `../construct` primitives 鈥?no hand-typed path data anywhere (ADR-014 搂7).
 */

import type { IconDefinition } from "../construct/types";
import type { MorphPair } from "../validate";
import { arrowRight } from "./arrow-right";
import { bell } from "./bell";
import { check } from "./check";
import { chevronDown } from "./chevron-down";
import { chevronRight } from "./chevron-right";
import { close } from "./close";
import { download } from "./download";
import { eye } from "./eye";
import { eyeOff } from "./eye-off";
import { heart } from "./heart";
import { home } from "./home";
import { info } from "./info";
import { lock } from "./lock";
import { menu } from "./menu";
import { minus } from "./minus";
import { pause } from "./pause";
import { play } from "./play";
import { plus } from "./plus";
import { search } from "./search";
import { settings } from "./settings";
import { star } from "./star";
import { trash } from "./trash";
import { unlock } from "./unlock";
import { user } from "./user";

/** Every pilot icon, in manifest order. */
export const ICONS: readonly IconDefinition[] = [
  menu,
  close,
  plus,
  minus,
  check,
  chevronDown,
  chevronRight,
  arrowRight,
  search,
  home,
  settings,
  user,
  bell,
  heart,
  star,
  play,
  pause,
  eye,
  eyeOff,
  lock,
  unlock,
  trash,
  download,
  info,
];

/**
 * Declared morph pairs (spec 搂5.1). The table records design intent: when
 * `validateMorphPair` reports `morph.match-agreement`, the geometry's own
 * matching disagreed and the review packet says so rather than the table lying.
 */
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
  {
    from: "plus",
    to: "minus",
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: null },
    ],
  },
  {
    from: "plus",
    to: "close",
    // Both arms are identical capsules through the centre, so there is no
    // design intent to defend here; the table follows the matcher (which pairs
    // the horizontal arm with the falling stroke) instead of warning about it.
    contourMap: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ],
  },
  {
    from: "play",
    to: "pause",
    contourMap: [{ from: 0, to: 0 }],
  },
  {
    from: "eye",
    to: "eye-off",
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
      { from: 2, to: 2 },
    ],
  },
  {
    from: "lock",
    to: "unlock",
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
      { from: 2, to: 2 },
    ],
  },
];
