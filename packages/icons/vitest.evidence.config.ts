/**
 * Vitest config for the review-packet generator.
 *
 * `npm run evidence -w @fluxionkine/icons` writes `docs/evidence/icons/*.html`
 * (the morph frame strips) through the real planner. Like `generate`, the flag
 * lives here rather than in the npm script because `FOO=1 cmd` is not portable
 * and the repo takes no dependency on cross-env.
 */

import { defineConfig } from "vitest/config";
import type { UserConfigExport } from "vite";

const config: UserConfigExport = defineConfig({
  test: {
    include: ["test/evidence.test.ts"],
    env: { FLUXIONKINE_WRITE_EVIDENCE: "1" },
  },
});

export default config;
