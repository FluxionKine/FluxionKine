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
 * `validateMorphPair` reports `morph.match-agreement` as info, the geometry's
 * own matching disagreed — the table is authoritative now, not a claim.
 *
 * Since ADR-015 the table is not documentation either: the tests, the preview
 * bench, the review packet and Demo D hand it to `createMorphPlan` as
 * `correspondence`, so what the engine renders is what this table says. Every
 * table is complete on both sides — each source contour exactly once (paired or
 * disappearing), each target contour exactly once (paired or appearing) — and
 * the link order is the drawing order, because the planner emits one contour
 * per link.
 */
export const MORPH_PAIRS: readonly MorphPair[] = [
  {
    from: "menu",
    to: "close",
    // The middle bar (contour 1) is the one that disappears: that is the whole
    // point of the pair, and the automatic matcher gets it wrong (it prefers
    // the bottom bar). The two outer bars become the two strokes.
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: null },
      { from: 2, to: 1 },
    ],
  },
  {
    from: "plus",
    to: "minus",
    // The horizontal bar survives; the vertical one collapses in place.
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
    // The triangle becomes the left bar; the right bar has no source and grows
    // from its own centre (ADR-015 §3) instead of sliding in from the triangle.
    contourMap: [
      { from: 0, to: 0 },
      { from: null, to: 1 },
    ],
  },
  {
    from: "eye",
    to: "eye-off",
    // Lids and pupil stay paired; the slash has no source and grows in place.
    // Without the explicit table the matcher classifies the pupil as a hole and
    // fades it out instead (ADR-014 §1, ADR-015 Context).
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
      { from: 2, to: 2 },
      { from: null, to: 3 },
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
