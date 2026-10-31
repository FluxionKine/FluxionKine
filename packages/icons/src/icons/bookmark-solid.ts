/**
 * bookmark-solid — the marker filled, for the "saved" state.
 *
 * Same outer pentagon and fillets as `bookmark`; the offset hole is dropped, so
 * the mark is one silhouette. Solid fillets are capped at 2.5 by
 * `corner.radius-range`; everything here is ≤ 1.
 */

import { polygon } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { BOOKMARK_FILLETS, BOOKMARK_OUTLINE } from "./bookmark";

export const bookmarkSolid: IconDefinition = {
  id: "bookmark-solid",
  baseId: "bookmark",
  variant: "solid",
  family: "object",
  concept: "A filled page marker: the outline's pentagon with no inner hole.",
  contours: [
    polygon({
      name: "bookmark",
      points: BOOKMARK_OUTLINE,
      radius: BOOKMARK_FILLETS,
      anchors: [BOOKMARK_OUTLINE[0] as (typeof BOOKMARK_OUTLINE)[number]],
      solid: true,
    }),
  ],
};
