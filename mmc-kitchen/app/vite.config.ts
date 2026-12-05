import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Two builds from one source:
//   default  -> dist/      installable offline PWA (service worker + manifest)
//   single   -> dist-single/index.html, one self-contained file for the claude.ai artifact
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "single" ? [preact(), viteSingleFile()] : [preact()],
  define: { __PWA__: JSON.stringify(mode !== "single") },
  build: {
    outDir: mode === "single" ? "dist-single" : "dist",
    emptyOutDir: true,
    copyPublicDir: mode !== "single",
  },
  test: { environment: "node" },
}));
