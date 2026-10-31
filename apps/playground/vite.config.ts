import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

const entry = (file: string): string => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  // Relative asset URLs: the built demo can be served from any subpath.
  base: "./",
  server: { port: 5173 },
  preview: { port: 4173 },
  build: {
    target: "es2022",
    outDir: "dist",
    rollupOptions: {
      // Both pages are served from the same root; the demo page keeps its URL.
      input: {
        playground: entry("index.html"),
        icons: entry("icons.html"),
      },
    },
  },
});
