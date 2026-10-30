import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset URLs: the built demo can be served from any subpath.
  base: "./",
  server: { port: 5173 },
  preview: { port: 4173 },
  build: {
    target: "es2022",
    outDir: "dist",
  },
});
