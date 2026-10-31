/**
 * The icon registry.
 *
 * One entry per icon, in the order the manifest lists them: navigation,
 * action, status, media, social, object, with each solid variant immediately
 * after its outline (ADR-014 §6 variant model). Every definition lives in
 * `./<id>.ts` and is built only from `../construct` primitives — no hand-typed
 * path data anywhere (ADR-014 §7).
 */

import type { IconDefinition } from "../construct/types";
import type { MorphPair } from "../validate";
import { alertCircle } from "./alert-circle";
import { alertTriangle } from "./alert-triangle";
import { arrowDown } from "./arrow-down";
import { arrowLeft } from "./arrow-left";
import { arrowRight } from "./arrow-right";
import { arrowUp } from "./arrow-up";
import { bell } from "./bell";
import { bookmark } from "./bookmark";
import { bookmarkSolid } from "./bookmark-solid";
import { calendar } from "./calendar";
import { check } from "./check";
import { checkCircle } from "./check-circle";
import { chevronDown } from "./chevron-down";
import { chevronLeft } from "./chevron-left";
import { chevronRight } from "./chevron-right";
import { chevronUp } from "./chevron-up";
import { clock } from "./clock";
import { close } from "./close";
import { copy } from "./copy";
import { download } from "./download";
import { externalLink } from "./external-link";
import { eye } from "./eye";
import { eyeOff } from "./eye-off";
import { file } from "./file";
import { filter } from "./filter";
import { folder } from "./folder";
import { heart } from "./heart";
import { heartSolid } from "./heart-solid";
import { helpCircle } from "./help-circle";
import { home } from "./home";
import { image } from "./image";
import { info } from "./info";
import { link } from "./link";
import { lock } from "./lock";
import { mail } from "./mail";
import { menu } from "./menu";
import { message } from "./message";
import { minus } from "./minus";
import { minusCircle } from "./minus-circle";
import { moreHorizontal } from "./more-horizontal";
import { moreVertical } from "./more-vertical";
import { pause } from "./pause";
import { pencil } from "./pencil";
import { play } from "./play";
import { plus } from "./plus";
import { plusCircle } from "./plus-circle";
import { redo } from "./redo";
import { refresh } from "./refresh";
import { search } from "./search";
import { settings } from "./settings";
import { share } from "./share";
import { skipBack } from "./skip-back";
import { skipForward } from "./skip-forward";
import { sort } from "./sort";
import { star } from "./star";
import { starSolid } from "./star-solid";
import { stop } from "./stop";
import { stopSolid } from "./stop-solid";
import { trash } from "./trash";
import { undo } from "./undo";
import { unlock } from "./unlock";
import { upload } from "./upload";
import { user } from "./user";
import { volume } from "./volume";
import { volumeOff } from "./volume-off";
import { xCircle } from "./x-circle";

/** Every registered icon, in manifest order. */
export const ICONS: readonly IconDefinition[] = [
  // navigation
  menu,
  close,
  plus,
  minus,
  check,
  chevronDown,
  chevronUp,
  chevronRight,
  chevronLeft,
  arrowRight,
  arrowLeft,
  arrowUp,
  arrowDown,
  moreHorizontal,
  moreVertical,
  externalLink,
  search,
  home,
  // action
  settings,
  upload,
  share,
  filter,
  sort,
  refresh,
  undo,
  redo,
  link,
  pencil,
  copy,
  eye,
  eyeOff,
  lock,
  unlock,
  trash,
  download,
  // status
  info,
  alertTriangle,
  alertCircle,
  checkCircle,
  xCircle,
  helpCircle,
  plusCircle,
  minusCircle,
  // media
  play,
  pause,
  stop,
  stopSolid,
  skipForward,
  skipBack,
  volume,
  volumeOff,
  // social
  user,
  bell,
  heart,
  heartSolid,
  star,
  starSolid,
  // object
  mail,
  calendar,
  clock,
  folder,
  file,
  image,
  bookmark,
  bookmarkSolid,
  message,
];

/**
 * Declared morph pairs (spec §5.1). The table records design intent: when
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
    // ADR-016: rotation probe — the A5 merge switches this pair to auto and it
    // is the one rotation probe that actually turns (θ ≈ −44.7°).
    contourMap: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ],
    rotation: "auto",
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
  // ── Wave 1 (A4) ──────────────────────────────────────────────────────────
  {
    from: "check-circle",
    to: "x-circle",
    // The ring is identical on both sides, so only the inner strokes are remade:
    // the check's short and long strokes become the two crossing strokes.
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
      { from: 2, to: 2 },
      { from: 3, to: 3 },
    ],
  },
  {
    from: "plus-circle",
    to: "minus-circle",
    // The ring survives; the vertical bar collapses into its own centre, the
    // same mechanism as plus -> minus.
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
      { from: 2, to: 2 },
      { from: 3, to: null },
    ],
  },
  {
    from: "play",
    to: "stop-solid",
    // Plan A4 asked for 1 → 1 ("triangle becomes square"). The hollow stop
    // outline is a frame (2 contours), which measures 1.24x ink at t = 0.5 and
    // fails; the solid stop is the 1-contour mark the row describes.
    contourMap: [{ from: 0, to: 0 }],
  },
  {
    from: "volume",
    to: "volume-off",
    // The speaker is identical on both sides; the inner wave becomes the slash
    // and the outer wave collapses in place.
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
      { from: 2, to: null },
    ],
  },
  {
    from: "heart",
    to: "heart-solid",
    // The solid heart is the outline without its hole: the hole collapses to
    // its own centroid (ADR-015 §3), the outer contour stays paired.
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: null },
    ],
  },
  {
    from: "star",
    to: "star-solid",
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: null },
    ],
  },
  {
    from: "bookmark",
    to: "bookmark-solid",
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: null },
    ],
  },
  {
    from: "chevron-down",
    to: "chevron-up",
    // Rotation probe. The two arms are swapped explicitly; under ADR-016's
    // rotation the pair is a no-op (the arms are congruent capsules, so the
    // shortest motion wins and θ stays at 0.77°). Declared "auto" so the rule
    // and the gate see it, as plan §3 requires.
    contourMap: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ],
    rotation: "auto",
  },
  {
    from: "chevron-right",
    to: "chevron-left",
    // Rotation probe. Unlike the down/up pair, the passing table is the
    // identity: the two chevrons are mirror images, so arm i's counterpart is
    // arm i, not the other one. Like the other chevron pair, ADR-016's rotation
    // is a no-op here (θ ≈ 0.77°, below the 20° threshold).
    contourMap: [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
    ],
    rotation: "auto",
  },
];
