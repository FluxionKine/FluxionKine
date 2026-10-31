/**
 * menu — three equal horizontal bars with fully rounded ends.
 *
 * Capsule centres at x = 4 and x = 20 with a 2-unit weight, so each bar spans
 * x 3..21 and the three bars sit on y = 6 / 12 / 18 (4 units of clear space
 * between them, double the spec's minimum). Concept and numbers are unchanged
 * from the retired `tooling/icons/generate-demo-icons.mjs`; the bytes are
 * verified by `test/migration.test.ts`.
 */

import { pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const menu: IconDefinition = {
  id: "menu",
  family: "navigation",
  concept: "Three equal horizontal bars, fully rounded ends, centred vertically.",
  contours: [
    pill([4, 6], [20, 6], { name: "top bar" }),
    pill([4, 12], [20, 12], { name: "middle bar" }),
    pill([4, 18], [20, 18], { name: "bottom bar" }),
  ],
};
