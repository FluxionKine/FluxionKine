/**
 * Vitest config for the one test file allowed to write to disk.
 *
 * `test/generate.test.ts` runs in two modes:
 *
 * - default (root `npm test`): read-only drift check — generate every SVG in
 *   memory and compare it byte for byte with the committed file;
 * - `FLUXIONKINE_WRITE_ICONS=1` (`npm run generate -w @fluxionkine/icons`):
 *   write the generated files back.
 *
 * The flag lives in this config instead of the npm script because `FOO=1 cmd`
 * does not work in cmd.exe and the repo takes no dependency on cross-env.
 */

import { defineConfig } from "vitest/config";
import type { UserConfigExport } from "vite";

const config: UserConfigExport = defineConfig({
  test: {
    include: ["test/generate.test.ts"],
    env: { FLUXIONKINE_WRITE_ICONS: "1" },
  },
});

export default config;
